import { createAdminClient } from '@/lib/supabase/admin'
import { fetchApi, getApiSportsKey } from '@/lib/server/api-football'
import { fetchApiFootballCom, getApiFootballComKey } from '@/lib/server/apifootball-com'
import { fetchOddsApiFinalScores } from '@/lib/server/the-odds-api'
import { fetchSportApiFinalScores } from '@/lib/server/sportapi'
import { fetchFootballDataFinalScores, hasFootballDataKey } from '@/lib/server/football-data'
import type { ApiFootballComEvent } from '@/lib/server/apifootball-com'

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
const LEGACY_FINISHED_STATUS = /finished|full.?time|after\s*(extra\s*time|penalt)/i
const IDS_PER_REQUEST = 20
const MAX_REQUESTS_PER_RUN = 3
const MATCH_DURATION_MS = 110 * 60_000
// API-Football's free plan allows 100 requests/day, so one instance syncs at most every 10 minutes.
const MIN_INTERVAL_MS = 10 * 60_000
const RESULT_CACHE_SECONDS = 900

const MATCH_WINNER_NAME = /match winner|1x2|full ?time result/i
const OVER_UNDER_NAME = /over\s*\/\s*under/i
const EXACT_SCORE_NAME = /exact score|correct score/i
const EXACT_SCORE_OUTCOME = /^(\d{1,3})\s*[:-]\s*(\d{1,3})$/
const FIRST_HALF_NAME = /first half|1st half/i
const SECOND_HALF_NAME = /second half|2nd half/i
const OVER_UNDER_OUTCOME = /^(over|under)\s+(\d{1,2}(?:\.\d{1,2})?)$/i
const OUTCOME_SIDES: Record<string, 'home' | 'draw' | 'away'> = {
  home: 'home', '1': 'home', '1 (home)': 'home',
  draw: 'draw', x: 'draw',
  away: 'away', '2': 'away', '2 (away)': 'away',
}
const DOUBLE_CHANCE_NAME = /double chance/i
const BOTH_TEAMS_TO_SCORE_NAME = /both teams to score|\bbtts\b/i
const DOUBLE_CHANCE_SIDES: Record<string, Array<'home' | 'draw' | 'away'>> = {
  'home or draw': ['home', 'draw'], '1x': ['home', 'draw'],
  'home or away': ['home', 'away'], '12': ['home', 'away'],
  'draw or away': ['draw', 'away'], x2: ['draw', 'away'],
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

function gradeDoubleChance(outcome: string, fullTime: Goals): GradedResult | null {
  const sides = DOUBLE_CHANCE_SIDES[outcome.trim().toLowerCase()]
  if (!sides) return null
  const winner = fullTime.home > fullTime.away ? 'home' : fullTime.home < fullTime.away ? 'away' : 'draw'
  return sides.includes(winner) ? 'won' : 'lost'
}

function gradeBothTeamsToScore(outcome: string, fullTime: Goals): GradedResult | null {
  const choice = outcome.trim().toLowerCase()
  if (choice !== 'yes' && choice !== 'no') return null
  const bothScored = fullTime.home > 0 && fullTime.away > 0
  return bothScored === (choice === 'yes') ? 'won' : 'lost'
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

const winnerOf = (home: number, away: number) => (home > away ? 'home' : home < away ? 'away' : 'draw')

// Markets priced by odds-model.ts. Matched by exact name so they never fall through to the generic graders below
// (for example "Home Team Total Goals" would otherwise be graded as a match total by the Over/Under rule).
function gradeModelMarket(marketName: string, outcome: string, fullTime: Goals): GradedResult | null | undefined {
  const name = marketName.trim().toLowerCase()
  const choice = outcome.trim().toLowerCase()
  const total = fullTime.home + fullTime.away
  const winner = winnerOf(fullTime.home, fullTime.away)

  switch (name) {
    case 'draw no bet':
      if (choice !== 'home' && choice !== 'away') return null
      return winner === 'draw' ? 'void' : winner === choice ? 'won' : 'lost'
    case 'home team total goals':
      return gradeOverUnder(outcome, fullTime.home)
    case 'away team total goals':
      return gradeOverUnder(outcome, fullTime.away)
    case 'total goals odd/even':
      if (choice !== 'odd' && choice !== 'even') return null
      return (total % 2 === 1) === (choice === 'odd') ? 'won' : 'lost'
    case 'exact total goals': {
      const match = /^(\d{1,2})(\+?)$/.exec(choice)
      if (!match) return null
      const goals = Number(match[1])
      return (match[2] ? total >= goals : total === goals) ? 'won' : 'lost'
    }
    case 'result & total goals 2.5':
    case 'result & btts': {
      const [sidePart, secondPart] = choice.split(' & ')
      const side = OUTCOME_SIDES[sidePart ?? '']
      if (!side || !secondPart) return null
      const second = name === 'result & btts' ? gradeBothTeamsToScore(secondPart, fullTime) : gradeOverUnder(secondPart, total)
      if (!second || second === 'void') return null
      return side === winner && second === 'won' ? 'won' : 'lost'
    }
    case 'handicap home -1':
    case 'handicap away -1': {
      const side = OUTCOME_SIDES[choice]
      if (!side) return null
      const adjusted = name === 'handicap home -1' ? winnerOf(fullTime.home - 1, fullTime.away) : winnerOf(fullTime.home, fullTime.away - 1)
      return side === adjusted ? 'won' : 'lost'
    }
    case 'win to nil':
      if (choice === 'home') return fullTime.home > fullTime.away && fullTime.away === 0 ? 'won' : 'lost'
      if (choice === 'away') return fullTime.away > fullTime.home && fullTime.home === 0 ? 'won' : 'lost'
      return null
    default:
      return undefined
  }
}

function gradeSelection(selection: { market_id: number | null; market_name: string | null; outcome: string | null; score: string | null; halftime_score: string | null }): GradedResult | null {
  const fullTime = parseScore(selection.score)
  if (!fullTime) return null
  const marketName = selection.market_name ?? ''
  const outcome = selection.outcome ?? ''

  const modelResult = gradeModelMarket(marketName, outcome, fullTime)
  if (modelResult !== undefined) return modelResult

  if (EXACT_SCORE_NAME.test(marketName)) return /half/i.test(marketName) ? null : gradeExactScore(outcome, fullTime)
  if (!/half/i.test(marketName) && DOUBLE_CHANCE_NAME.test(marketName)) return gradeDoubleChance(outcome, fullTime)
  if (!/half/i.test(marketName) && BOTH_TEAMS_TO_SCORE_NAME.test(marketName)) return gradeBothTeamsToScore(outcome, fullTime)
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
  if (error) throw new Error(`Could not load pending selections: ${error.message}`)
  if (!data?.length) return

  const idsByResult: Record<GradedResult, string[]> = { won: [], lost: [], void: [] }
  for (const selection of data) {
    const result = gradeSelection(selection)
    if (result) idsByResult[result].push(selection.id)
  }

  for (const result of ['won', 'lost', 'void'] as const) {
    if (idsByResult[result].length === 0) continue
    const { error: updateError } = await admin
      .from('lagobet_bet_selections')
      .update({ result, result_updated_at: new Date().toISOString() })
      .in('id', idsByResult[result])
      .eq('result', 'pending')
    if (updateError) throw new Error(`Could not save ${result} selection results: ${updateError.message}`)
  }
}

async function settleCompletedBets(admin: AdminClient) {
  const { data, error } = await admin
    .from('lagobet_bets')
    .select('id, lagobet_bet_selections(result)')
    .eq('status', 'placed')
    .is('cashed_out_at', null)
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw new Error(`Could not load placed bets for settlement: ${error.message}`)
  if (!data?.length) return

  const readyBets = data.flatMap((bet) => {
    const selections = (bet.lagobet_bet_selections ?? []) as Array<{ result: string | null }>
    if (selections.length === 0 || selections.some((selection) => selection.result !== 'won' && selection.result !== 'lost')) return []
    return [{ id: bet.id, result: selections.some((selection) => selection.result === 'lost') ? 'lost' : 'won' }]
  })

  for (let index = 0; index < readyBets.length; index += 25) {
    const settlements = await Promise.all(readyBets.slice(index, index + 25).map(({ id, result }) =>
      admin.rpc('lagobet_admin_settle_bet', { p_bet_id: id, p_result: result }),
    ))
    const failedSettlement = settlements.find(({ error }) => error)
    if (failedSettlement?.error) throw new Error(`Could not settle a completed bet: ${failedSettlement.error.message}`)
  }
}

function parseExternalScore(value: unknown) {
  if (typeof value === 'number') return isGoalCount(value) ? value : null
  if (typeof value === 'string' && /^\d{1,3}$/.test(value.trim())) return Number(value.trim())
  return null
}

function apiFootballLocalDate(value: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Dar_es_Salaam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value))
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

async function saveFixtureScore(admin: AdminClient, eventId: string, score: string, halftimeScore?: string | null) {
  const update = {
    score,
    result_updated_at: new Date().toISOString(),
    ...(halftimeScore !== undefined ? { halftime_score: halftimeScore } : {}),
  }
  const { error } = await admin
    .from('lagobet_bet_selections')
    .update(update)
    .eq('event_id', eventId)
    .is('score', null)
  if (error) throw new Error(`Could not save final score for event ${eventId}: ${error.message}`)
}

async function saveLegacyFixtureScore(admin: AdminClient, eventId: string, fixture: ApiFootballComEvent) {
  const status = String(fixture.match_status ?? '').trim()
  if (!LEGACY_FINISHED_STATUS.test(status)) return
  const score = formatScore(parseExternalScore(fixture.match_hometeam_score), parseExternalScore(fixture.match_awayteam_score))
  if (!score) return
  const halftimeScore = formatScore(parseExternalScore(fixture.match_hometeam_halftime_score), parseExternalScore(fixture.match_awayteam_halftime_score))
  await saveFixtureScore(admin, eventId, score, halftimeScore)
}

async function fetchFinishedScores(admin: AdminClient) {
  if (!getApiSportsKey() && !getApiFootballComKey() && !process.env.ODDS_API_KEY && !process.env.SPORTAPI_API_KEY && !hasFootballDataKey()) return
  const now = Date.now()
  if (now - lastRunAt < MIN_INTERVAL_MS) return

  const { data: pending, error: pendingError } = await admin
    .from('lagobet_bet_selections')
    .select('event_id')
    .is('score', null)
    .limit(1000)
  if (pendingError) throw new Error(`Could not load selections awaiting scores: ${pendingError.message}`)
  if (!pending?.length) return
  lastRunAt = now

  const eventIds = [...new Set(pending.map((row) => row.event_id as string))]
  const beforeKickoffCutoff = new Date(now - MATCH_DURATION_MS).toISOString()
  const oddsApiLookback = new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString()
  const [apiSportsResult, apiFootballResult, oddsApiEventsResult, sportApiEventsResult, footballDataEventsResult] = await Promise.all([
    getApiSportsKey()
      ? admin.from('lagobet_events').select('id, provider_event_id, starts_at').in('id', eventIds).like('provider_event_id', 'apisports:%').lt('starts_at', beforeKickoffCutoff).order('starts_at', { ascending: true }).limit(IDS_PER_REQUEST * MAX_REQUESTS_PER_RUN)
      : Promise.resolve({ data: [] as { id: string; provider_event_id: string; starts_at: string }[], error: null }),
    getApiFootballComKey()
      ? admin.from('lagobet_events').select('id, provider_event_id, starts_at').in('id', eventIds).like('provider_event_id', 'apifootball:%').lt('starts_at', beforeKickoffCutoff).order('starts_at', { ascending: false }).limit(IDS_PER_REQUEST * MAX_REQUESTS_PER_RUN)
      : Promise.resolve({ data: [] as { id: string; provider_event_id: string; starts_at: string }[], error: null }),
    process.env.ODDS_API_KEY
      ? admin.from('lagobet_events').select('id, provider_event_id, competition').in('id', eventIds).like('provider_event_id', 'oddsapi:%').lt('starts_at', beforeKickoffCutoff).gte('starts_at', oddsApiLookback).limit(IDS_PER_REQUEST * MAX_REQUESTS_PER_RUN)
      : Promise.resolve({ data: [] as { id: string; provider_event_id: string; competition: string | null }[], error: null }),
    process.env.SPORTAPI_API_KEY
      ? admin.from('lagobet_events').select('id, provider_event_id, starts_at').in('id', eventIds).like('provider_event_id', 'sportapi:%').lt('starts_at', beforeKickoffCutoff).order('starts_at', { ascending: true }).limit(60)
      : Promise.resolve({ data: [] as { id: string; provider_event_id: string; starts_at: string }[], error: null }),
    hasFootballDataKey()
      ? admin.from('lagobet_events').select('id, provider_event_id').in('id', eventIds).like('provider_event_id', 'footballdata:%').lt('starts_at', beforeKickoffCutoff).order('starts_at', { ascending: true }).limit(60)
      : Promise.resolve({ data: [] as { id: string; provider_event_id: string }[], error: null }),
  ])

  const apiSportsEvents = apiSportsResult.data ?? []
  const eventIdByFixture = new Map<string, string>()
  for (const event of apiSportsEvents) {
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
      await saveFixtureScore(admin, eventId, score, halftimeScore)
    }
  }

  const oddsApiEvents = oddsApiEventsResult.data ?? []
  const oddsApiFinalScores = await fetchOddsApiFinalScores(oddsApiEvents)
  await Promise.all(oddsApiFinalScores.map(({ eventId, score }) => saveFixtureScore(admin, eventId, score)))

  const sportApiEvents = sportApiEventsResult.data ?? []
  const sportApiFinalScores = await fetchSportApiFinalScores(sportApiEvents)
  await Promise.all(sportApiFinalScores.map(({ eventId, score }) => saveFixtureScore(admin, eventId, score)))

  const footballDataFinalScores = await fetchFootballDataFinalScores(footballDataEventsResult.data ?? [])
  await Promise.all(footballDataFinalScores.map(({ eventId, score, halftimeScore }) => saveFixtureScore(admin, eventId, score, halftimeScore)))

  const legacyEvents = apiFootballResult.data ?? []
  const eventsByLocalDate = new Map<string, typeof legacyEvents>()
  for (const event of legacyEvents) {
    const date = apiFootballLocalDate(event.starts_at)
    eventsByLocalDate.set(date, [...(eventsByLocalDate.get(date) ?? []), event])
  }
  const dates = [...eventsByLocalDate.keys()].sort().reverse().slice(0, MAX_REQUESTS_PER_RUN)
  for (const date of dates) {
    const fixtures = await fetchApiFootballCom<ApiFootballComEvent[]>({
      action: 'get_events',
      from: date,
      to: date,
      timezone: 'Africa/Dar_es_Salaam',
    }, RESULT_CACHE_SECONDS)
    if (!Array.isArray(fixtures)) continue
    const eventIdByMatch = new Map((eventsByLocalDate.get(date) ?? []).map((event) => [
      String(event.provider_event_id).slice('apifootball:'.length), event.id,
    ]))
    for (const fixture of fixtures) {
      const eventId = eventIdByMatch.get(String(fixture.match_id ?? ''))
      if (eventId) await saveLegacyFixtureScore(admin, eventId, fixture)
    }
  }
}

export async function syncFinishedFixtureScores() {
  const admin = createAdminClient()
  await fetchFinishedScores(admin)
  await gradePendingSelections(admin)
  await settleCompletedBets(admin)
}
