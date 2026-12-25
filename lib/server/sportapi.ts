import { createAdminClient } from '@/lib/supabase/admin'
import type { OddsMarket } from '@/lib/markets'
import { buildModelMarkets, expectedGoals, type LeagueTableRow } from '@/lib/server/odds-model'

export type SportApiFixture = {
  id?: number
  home_id?: number
  away_id?: number
  league_id?: number
  kickoff_utc?: string
  home_team?: string
  away_team?: string
  league_name?: string
  status?: string
  minute?: string | number | null
  home_score?: number | null
  away_score?: number | null
}

type SportApiFixturesResponse = { success?: boolean; data?: SportApiFixture[] }
type SportApiFootballEvent = {
  id: string
  sport: 'football'
  competition: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open' | 'live'
  minute: number | null
  home_score: number | null
  away_score: number | null
  odds_home: number | null
  odds_draw: number | null
  odds_away: number | null
  odds_markets: OddsMarket[]
}
type StoredSportApiEvent = { id: string; provider_event_id: string; starts_at: string }
type SportApiStandingRow = { team?: { id?: number }; played?: number; goals_for?: number; goals_against?: number }
type SportApiStandingsResponse = {
  success?: boolean
  data?: SportApiStandingRow[]
  groups?: { data?: SportApiStandingRow[]; rows?: SportApiStandingRow[] }[] | null
}

const API_ROOT = 'https://sportapi.ai/api'
const CACHE_SECONDS = 1_200
const STANDINGS_CACHE_SECONDS = 86_400
const MAX_PRICED_LEAGUES = 40
const LIVE_STATUS = /^live$/i
const FINISHED_STATUS = /^(ft|aet|pens)$/i
const UPCOMING_STATUS = /^scheduled$/i

function sportApiDate(offsetDays: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  const date = new Date(Date.UTC(Number(part('year')), Number(part('month')) - 1, Number(part('day')) + offsetDays))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

async function fetchSportApi<T>(path: string, revalidate = CACHE_SECONDS): Promise<T | null> {
  const key = process.env.SPORTAPI_API_KEY
  if (!key) return null

  try {
    const response = await fetch(`${API_ROOT}${path}`, {
      headers: { 'X-Api-Key': key },
      next: { revalidate },
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

async function fetchLeagueTable(leagueId: number): Promise<LeagueTableRow[] | null> {
  const response = await fetchSportApi<SportApiStandingsResponse>(`/standings/${leagueId}`, STANDINGS_CACHE_SECONDS)
  if (response?.success !== true) return null
  const rows = [
    ...(Array.isArray(response.data) ? response.data : []),
    ...(Array.isArray(response.groups) ? response.groups : []).flatMap((group) => group?.data ?? group?.rows ?? []),
  ]
  return rows.flatMap((row) => {
    const teamId = row?.team?.id
    if (!Number.isSafeInteger(teamId) || !isCount(row.played) || !isCount(row.goals_for) || !isCount(row.goals_against)) return []
    return [{ teamId: Number(teamId), played: row.played, goalsFor: row.goals_for, goalsAgainst: row.goals_against }]
  })
}

async function fetchLeagueTables(fixtures: SportApiFixture[]) {
  const leagueIds = [...new Set(fixtures.flatMap((fixture) =>
    UPCOMING_STATUS.test(String(fixture?.status ?? '')) && Number.isSafeInteger(fixture.league_id) ? [Number(fixture.league_id)] : [],
  ))].slice(0, MAX_PRICED_LEAGUES)
  const tables = await Promise.all(leagueIds.map(async (leagueId) => [leagueId, await fetchLeagueTable(leagueId)] as const))
  return new Map(tables)
}

function modelMarkets(fixture: SportApiFixture, tables: Map<number, LeagueTableRow[] | null>) {
  if (!Number.isSafeInteger(fixture.league_id) || !Number.isSafeInteger(fixture.home_id) || !Number.isSafeInteger(fixture.away_id)) return []
  const table = tables.get(Number(fixture.league_id))
  const goals = table ? expectedGoals(table, Number(fixture.home_id), Number(fixture.away_id)) : null
  return goals ? buildModelMarkets(goals.home, goals.away) : []
}

function withModelOdds(event: SportApiFootballEvent, markets: OddsMarket[]): SportApiFootballEvent {
  if (event.status !== 'open' || markets.length === 0) return event
  const result = (outcome: string) => markets.find((market) => market.market_id === 1 && market.outcome === outcome)?.odds ?? null
  return { ...event, odds_home: result('Home'), odds_draw: result('Draw'), odds_away: result('Away'), odds_markets: markets }
}

function mapFixture(fixture: SportApiFixture): SportApiFootballEvent | null {
  if (!fixture || typeof fixture !== 'object') return null
  const id = fixture.id
  const home = typeof fixture.home_team === 'string' ? fixture.home_team.trim() : ''
  const away = typeof fixture.away_team === 'string' ? fixture.away_team.trim() : ''
  const kickoff = new Date(typeof fixture.kickoff_utc === 'string' ? fixture.kickoff_utc : '')
  const status = typeof fixture.status === 'string' ? fixture.status : ''
  const isLive = LIVE_STATUS.test(status)
  if (!Number.isSafeInteger(id) || !id || !home || !away || !Number.isFinite(kickoff.getTime())) return null
  if (!isLive && (!UPCOMING_STATUS.test(status) || kickoff.getTime() <= Date.now())) return null

  const minuteValue = fixture.minute
  const minute = typeof minuteValue === 'number' && Number.isFinite(minuteValue)
    ? Math.max(0, Math.floor(minuteValue))
    : typeof minuteValue === 'string' && /^\d+$/.test(minuteValue)
      ? Number(minuteValue)
      : null
  const validScore = (score: unknown) => typeof score === 'number' && Number.isInteger(score) && score >= 0 && score <= 999

  return {
    id: `sportapi:${id}`,
    sport: 'football' as const,
    competition: typeof fixture.league_name === 'string' ? fixture.league_name.trim() || 'Soka' : 'Soka',
    home_team: home,
    away_team: away,
    starts_at: kickoff.toISOString(),
    status: isLive ? 'live' as const : 'open' as const,
    minute,
    home_score: validScore(fixture.home_score) ? Number(fixture.home_score) : null,
    away_score: validScore(fixture.away_score) ? Number(fixture.away_score) : null,
    odds_home: null,
    odds_draw: null,
    odds_away: null,
    odds_markets: [] as { market_id: number; market_name: string; outcome: string; odds: number }[],
  }
}

export async function getSportApiFootballEvents() {
  if (!process.env.SPORTAPI_API_KEY) {
    return { events: [] as SportApiFootballEvent[], status: 'missing_key' as const }
  }

  const responses = await Promise.all(Array.from({ length: 7 }, (_, offset) =>
    fetchSportApi<SportApiFixturesResponse>(`/fixtures/date/${sportApiDate(offset)}`),
  ))
  const successfulResponses = responses.filter((response) => response?.success === true && Array.isArray(response.data))
  if (successfulResponses.length === 0) {
    return { events: [] as SportApiFootballEvent[], status: 'unavailable' as const }
  }

  const fixtures = successfulResponses.flatMap((response) => response?.data ?? [])
  const tables = await fetchLeagueTables(fixtures)
  const eventsById = new Map<string, SportApiFootballEvent>()
  for (const fixture of fixtures) {
    const event = mapFixture(fixture)
    if (event) eventsById.set(event.id, withModelOdds(event, modelMarkets(fixture, tables)))
  }
  const events = [...eventsById.values()].sort((left, right) => {
    if (left.status !== right.status) return left.status === 'live' ? -1 : 1
    return new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
  })
  if (events.length === 0) return { events: [], status: 'empty' as const }

  try {
    const admin = createAdminClient()
    const now = new Date().toISOString()
    const rows = events.map((event) => ({
      provider_event_id: event.id,
      sport: 'football',
      competition: event.competition,
      home_team: event.home_team,
      away_team: event.away_team,
      starts_at: event.starts_at,
      status: event.status,
      minute: event.minute,
      home_score: event.home_score,
      away_score: event.away_score,
      odds_home: event.odds_home,
      odds_draw: event.odds_draw,
      odds_away: event.odds_away,
      odds_markets: event.odds_markets,
      is_active: event.odds_markets.length > 0,
      is_demo: false,
      updated_at: now,
    }))
    const { data, error } = await admin
      .from('lagobet_events')
      .upsert(rows, { onConflict: 'provider_event_id' })
      .select('id, provider_event_id')
    if (error || !data) return { events: [], status: 'unavailable' as const }

    const ids = new Map(data.map((event) => [event.provider_event_id, event.id]))
    const savedEvents = events.flatMap((event) => {
      const id = ids.get(event.id)
      return id ? [{ ...event, id }] : []
    })
    return { events: savedEvents, status: savedEvents.length > 0 ? 'ready' as const : 'unavailable' as const }
  } catch {
    return { events: [], status: 'unavailable' as const }
  }
}

function finalScore(fixture: SportApiFixture) {
  const status = typeof fixture?.status === 'string' ? fixture.status : ''
  if (!fixture || typeof fixture !== 'object' || !FINISHED_STATUS.test(status)) return null
  const validScore = (score: unknown): score is number =>
    typeof score === 'number' && Number.isInteger(score) && score >= 0 && score <= 999
  if (!validScore(fixture.home_score) || !validScore(fixture.away_score)) return null
  return `${fixture.home_score}-${fixture.away_score}`
}

function fixtureCalendarDate(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export async function fetchSportApiFinalScores(events: StoredSportApiEvent[]) {
  if (!process.env.SPORTAPI_API_KEY || events.length === 0) return []

  const targetsByDate = new Map<string, Array<{ id: string; fixtureId: string }>>()
  for (const event of events) {
    const fixtureId = event.provider_event_id.slice('sportapi:'.length)
    const date = fixtureCalendarDate(event.starts_at)
    if (!/^\d+$/.test(fixtureId) || !date) continue
    targetsByDate.set(date, [...(targetsByDate.get(date) ?? []), { id: event.id, fixtureId }])
  }

  const date = [...targetsByDate.keys()].sort()[0]
  if (!date) return []
  const response = await fetchSportApi<SportApiFixturesResponse>(`/fixtures/date/${date}`)
  if (response?.success !== true || !Array.isArray(response.data)) return []

  const fixturesById = new Map(response.data.flatMap((fixture) =>
    fixture && typeof fixture === 'object' && Number.isSafeInteger(fixture.id)
      ? [[String(fixture.id), fixture] as const]
      : [],
  ))
  return (targetsByDate.get(date) ?? []).flatMap((target) => {
    const fixture = fixturesById.get(target.fixtureId)
    const score = fixture ? finalScore(fixture) : null
    return score ? [{ eventId: target.id, score }] : []
  })
}
