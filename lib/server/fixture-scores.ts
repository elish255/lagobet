import { createAdminClient } from '@/lib/supabase/admin'
import { fetchApi, getApiFootballKey } from '@/lib/server/api-football'

type FixtureResult = {
  fixture?: { id?: number; status?: { short?: string } }
  goals?: { home?: number | null; away?: number | null }
  score?: {
    halftime?: { home?: number | null; away?: number | null }
    fulltime?: { home?: number | null; away?: number | null }
  }
}

type FixturesResponse = { errors?: Record<string, unknown> | string[]; response?: FixtureResult[] }
type AdminClient = ReturnType<typeof createAdminClient>
type GradedResult = 'won' | 'lost' | 'void'
type Goals = { home: number; away: number }

const FINISHED_STATUSES = new Set(['FT', 'AET', 'PEN'])
const IDS_PER_REQUEST = 20
const MAX_REQUESTS_PER_RUN = 3
const MATCH_DURATION_MS = 110 * 60_000
// API-Football's free plan allows 100 requests/day, so one instance syncs at most every 10 minutes.
const MIN_INTERVAL_MS = 10 * 60_000
const RESULT_CACHE_SECONDS = 900

const MATCH_WINNER_NAME = /match winner|1x2|full ?time result/i
const OVER_UNDER_NAME = /over\s*\/\s*under/i
const EXACT_SCORE_NAME = /exact score/i
const EXACT_SCORE_OUTCOME = /^(\d{1,3})\s*[:-]\s*(\d{1,3})$/
const FIRST_HALF_NAME = /first half|1st half/i
const SECOND_HALF_NAME = /second half|2nd half/i
const OVER_UNDER_OUTCOME = /^(over|under)\s+(\d{1,2}(?:\.\d{1,2})?)$/i
const OUTCOME_SIDES: Record<string, 'home' | 'draw' | 'away'> = {
  home: 'home', '1': 'home', '1 (home)': 'home',
  draw: 'draw', x: 'draw',
  away: 'away', '2': 'away', '2 (away)': 'away',
}

let lastRunAt = 0

function isGoalCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 999
}

function formatScore(home: unknown, away: unknown) {
  return isGoalCount(home) && isGoalCount(away) ? `${home}-${away}` : null
}

function parseScore(score: string | null): Goals | null {
  const match = score ? /^(\d{1,3})-(\d{1,3})$/.exec(score) : null
  return match ? { home: Number(match[1]), away: Number(match[2]) } : null
}

function gradeMatchWinner(outcome: string, fullTime: Goals): GradedResult | null {
  const side = OUTCOME_SIDES[outcome.trim().toLowerCase()]
  if (!side) return null
  const winner = fullTime.home > fullTime.away ? 'home' : fullTime.home < fullTime.away ? 'away' : 'draw'
  return side === winner ? 'won' : 'lost'
}

function gradeExactScore(outcome: string, fullTime: Goals): GradedResult | null {
  const match = EXACT_SCORE_OUTCOME.exec(outcome.trim())
  if (!match) return null
  const isExact = Number(match[1]) === fullTime.home && Number(match[2]) === fullTime.away
  return isExact ? 'won' : 'lost'
}

function gradeOverUnder(outcome: string, totalGoals: number): GradedResult | null {
  const match = OVER_UNDER_OUTCOME.exec(outcome.trim())
  if (!match) return null
  const line = Number(match[2])
  if (totalGoals === line) return 'void'
  const isOver = match[1].toLowerCase() === 'over'
  return (totalGoals > line) === isOver ? 'won' : 'lost'
}

function overUnderGoals(marketName: string, fullTime: Goals, halfTime: Goals | null) {
  if (FIRST_HALF_NAME.test(marketName)) return halfTime ? halfTime.home + halfTime.away : null
  if (SECOND_HALF_NAME.test(marketName)) {
    if (!halfTime) return null
    const secondHalf = fullTime.home + fullTime.away - (halfTime.home + halfTime.away)
    return secondHalf >= 0 ? secondHalf : null
  }
  return fullTime.home + fullTime.away
}

function gradeSelection(selection: { market_id: number | null; market_name: string | null; outcome: string | null; score: string | null; halftime_score: string | null }): GradedResult | null {
  const fullTime = parseScore(selection.score)
  if (!fullTime) return null
  const marketName = selection.market_name ?? ''
  const outcome = selection.outcome ?? ''

  if (EXACT_SCORE_NAME.test(marketName)) return gradeExactScore(outcome, fullTime)
  if (OVER_UNDER_NAME.test(marketName)) {
    const goals = overUnderGoals(marketName, fullTime, parseScore(selection.halftime_score))
    return goals === null ? null : gradeOverUnder(outcome, goals)
  }
  const isMatchWinner = marketName ? MATCH_WINNER_NAME.test(marketName) && !/half/i.test(marketName) : selection.market_id === 1
  return isMatchWinner ? gradeMatchWinner(outcome, fullTime) : null
}

async function gradePendingSelections(admin: AdminClient) {
  const { data, error } = await admin
    .from('lagobet_bet_selections')
    .select('id, market_id, market_name, outcome, score, halftime_score')
    .eq('result', 'pending')
    .not('score', 'is', null)
    .limit(1000)
  if (error || !data?.length) return

  const idsByResult: Record<GradedResult, string[]> = { won: [], lost: [], void: [] }
  for (const selection of data) {
    const result = gradeSelection(selection)
    if (result) idsByResult[result].push(selection.id)
  }

  for (const result of ['won', 'lost', 'void'] as const) {
    if (idsByResult[result].length === 0) continue
    await admin
      .from('lagobet_bet_selections')
      .update({ result, result_updated_at: new Date().toISOString() })
      .in('id', idsByResult[result])
      .eq('result', 'pending')
  }
}

async function fetchFinishedScores(admin: AdminClient) {
  if (!getApiFootballKey()) return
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
      const score = formatScore(fixture.score?.fulltime?.home ?? fixture.goals?.home, fixture.score?.fulltime?.away ?? fixture.goals?.away)
      if (!eventId || !score) continue
      const halftimeScore = formatScore(fixture.score?.halftime?.home, fixture.score?.halftime?.away)
      await admin
        .from('lagobet_bet_selections')
        .update({ score, halftime_score: halftimeScore, result_updated_at: new Date().toISOString() })
        .eq('event_id', eventId)
        .is('score', null)
    }
  }
}

export async function syncFinishedFixtureScores() {
  const admin = createAdminClient()
  await fetchFinishedScores(admin)
  await gradePendingSelections(admin)
}
