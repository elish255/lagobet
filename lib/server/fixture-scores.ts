import { createAdminClient } from '@/lib/supabase/admin'
import { fetchApi } from '@/lib/server/api-football'

type FixtureResult = {
  fixture?: { id?: number; status?: { short?: string } }
  goals?: { home?: number | null; away?: number | null }
  score?: { fulltime?: { home?: number | null; away?: number | null } }
}

type FixturesResponse = { errors?: Record<string, unknown> | string[]; response?: FixtureResult[] }

const FINISHED_STATUSES = new Set(['FT', 'AET', 'PEN'])
const IDS_PER_REQUEST = 20
const MAX_REQUESTS_PER_RUN = 3
const MATCH_DURATION_MS = 110 * 60_000
// API-Football's free plan allows 100 requests/day, so one instance syncs at most every 10 minutes.
const MIN_INTERVAL_MS = 10 * 60_000
const RESULT_CACHE_SECONDS = 900

let lastRunAt = 0

function isGoalCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 999
}

function fullTimeScore(fixture: FixtureResult) {
  const home = fixture.score?.fulltime?.home ?? fixture.goals?.home
  const away = fixture.score?.fulltime?.away ?? fixture.goals?.away
  return isGoalCount(home) && isGoalCount(away) ? `${home}-${away}` : null
}

export async function syncFinishedFixtureScores() {
  if (!process.env.API_FOOTBALL_KEY) return
  const now = Date.now()
  if (now - lastRunAt < MIN_INTERVAL_MS) return
  lastRunAt = now

  const admin = createAdminClient()
  const { data: pending, error: pendingError } = await admin
    .from('lagobet_bet_selections')
    .select('event_id')
    .is('score', null)
    .limit(1000)
  if (pendingError || !pending?.length) return

  const eventIds = [...new Set(pending.map((row) => row.event_id as string))]
  const { data: events, error: eventsError } = await admin
    .from('lagobet_events')
    .select('id, provider_event_id')
    .in('id', eventIds)
    .like('provider_event_id', 'apisports:%')
    .lt('starts_at', new Date(now - MATCH_DURATION_MS).toISOString())
    .order('starts_at', { ascending: true })
    .limit(IDS_PER_REQUEST * MAX_REQUESTS_PER_RUN)
  if (eventsError || !events?.length) return

  const eventIdByFixture = new Map<string, string>()
  for (const event of events) {
    const fixtureId = String(event.provider_event_id).slice('apisports:'.length)
    if (/^\d+$/.test(fixtureId)) eventIdByFixture.set(fixtureId, event.id)
  }
  const fixtureIds = [...eventIdByFixture.keys()]

  for (let index = 0; index < fixtureIds.length; index += IDS_PER_REQUEST) {
    const chunk = fixtureIds.slice(index, index + IDS_PER_REQUEST)
    const data = await fetchApi<FixturesResponse>(`/fixtures?ids=${chunk.join('-')}`, RESULT_CACHE_SECONDS)
    if (!data?.response) continue

    for (const fixture of data.response) {
      if (!FINISHED_STATUSES.has(fixture.fixture?.status?.short ?? '')) continue
      const eventId = eventIdByFixture.get(String(fixture.fixture?.id ?? ''))
      const score = fullTimeScore(fixture)
      if (!eventId || !score) continue
      await admin
        .from('lagobet_bet_selections')
        .update({ score, result_updated_at: new Date().toISOString() })
        .eq('event_id', eventId)
        .is('score', null)
    }
  }
}
