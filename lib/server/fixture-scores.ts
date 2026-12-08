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

type AdminClient = ReturnType<typeof createAdminClient>

const MATCH_WINNER_NAME = /match winner|1x2|full ?time result/i
const OUTCOME_SIDES: Record<string, 'home' | 'draw' | 'away'> = {
  home: 'home', '1': 'home', '1 (home)': 'home',
  draw: 'draw', x: 'draw',
  away: 'away', '2': 'away', '2 (away)': 'away',
}

function isMatchWinnerMarket(marketId: number | null, marketName: string | null) {
  if (marketName) return MATCH_WINNER_NAME.test(marketName)
  return marketId === 1
}

function gradeMatchWinner(outcome: string, score: string): 'won' | 'lost' | null {
  const side = OUTCOME_SIDES[outcome.trim().toLowerCase()]
  const match = /^(\d{1,3})-(\d{1,3})$/.exec(score)
  if (!side || !match) return null
  const home = Number(match[1])
  const away = Number(match[2])
  const winner = home > away ? 'home' : home < away ? 'away' : 'draw'
  return side === winner ? 'won' : 'lost'
}

async function gradeMatchWinnerSelections(admin: AdminClient) {
  const { data, error } = await admin
    .from('lagobet_bet_selections')
    .select('id, market_id, market_name, outcome, score')
    .eq('result', 'pending')
    .not('score', 'is', null)
    .limit(1000)
  if (error || !data?.length) return

  const idsByResult: Record<'won' | 'lost', string[]> = { won: [], lost: [] }
  for (const selection of data) {
    if (!isMatchWinnerMarket(selection.market_id, selection.market_name)) continue
    const result = gradeMatchWinner(String(selection.outcome ?? ''), String(selection.score))
    if (result) idsByResult[result].push(selection.id)
  }

  for (const result of ['won', 'lost'] as const) {
    if (idsByResult[result].length === 0) continue
    await admin
      .from('lagobet_bet_selections')
      .update({ result, result_updated_at: new Date().toISOString() })
      .in('id', idsByResult[result])
      .eq('result', 'pending')
  }
}

export async function syncFinishedFixtureScores() {
  const admin = createAdminClient()
  await fetchFinishedScores(admin)
  await gradeMatchWinnerSelections(admin)
}

async function fetchFinishedScores(admin: AdminClient) {
  if (!process.env.API_FOOTBALL_KEY) return
  const now = Date.now()
  if (now - lastRunAt < MIN_INTERVAL_MS) return
  lastRunAt = now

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
