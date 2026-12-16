import { createAdminClient } from '@/lib/supabase/admin'
import type { OddsMarket } from '@/lib/markets'
import { buildModelMarkets, expectedGoals, type LeagueTableRow } from '@/lib/server/odds-model'

type FootballDataScorePair = { home?: number | null; away?: number | null }
type FootballDataMatch = {
  id?: number
  utcDate?: string
  status?: string
  minute?: number | string | null
  competition?: { id?: number; name?: string }
  homeTeam?: { id?: number; name?: string; shortName?: string }
  awayTeam?: { id?: number; name?: string; shortName?: string }
  score?: { fullTime?: FootballDataScorePair; halfTime?: FootballDataScorePair }
}
type FootballDataMatchesResponse = { matches?: FootballDataMatch[] }
type FootballDataStandingsResponse = {
  standings?: { type?: string; table?: { team?: { id?: number }; playedGames?: number; goalsFor?: number; goalsAgainst?: number }[] }[]
}
type FootballDataEvent = {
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
type StoredFootballDataEvent = { id: string; provider_event_id: string }

const API_ROOT = 'https://api.football-data.org/v4'
const PROVIDER_PREFIX = 'footballdata:'
const CACHE_SECONDS = 1_200
const RESULT_CACHE_SECONDS = 600
const STANDINGS_CACHE_SECONDS = 12 * 3_600
const FIXTURE_WINDOW_DAYS = 7
const TABLE_PROVIDER = 'football-data'
// The free plan allows 10 requests per minute; leave room for the fixtures and results calls.
const MAX_TABLE_REFRESHES_PER_RUN = 6
const MAX_RESULT_IDS = 60
const LIVE_STATUS = /^(in_play|paused|live)$/i
const UPCOMING_STATUS = /^(scheduled|timed)$/i
const FINISHED_STATUS = /^(finished|awarded)$/i

function footballDataKey() {
  return process.env.FOOTBALL_DATA_API_KEY?.trim() || null
}

function isoDate(offsetDays: number) {
  const date = new Date(Date.now() + offsetDays * 86_400_000)
  return date.toISOString().slice(0, 10)
}

async function fetchFootballData<T>(path: string, revalidate = CACHE_SECONDS): Promise<T | null> {
  const key = footballDataKey()
  if (!key) return null

  try {
    const response = await fetch(`${API_ROOT}${path}`, {
      headers: { 'X-Auth-Token': key },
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
const validScore = (score: unknown): score is number => isCount(score) && score <= 999

type StandingsFetchResult = { rows: LeagueTableRow[] | null; rateLimited: boolean }

async function fetchCompetitionTable(competitionId: number): Promise<StandingsFetchResult> {
  const key = footballDataKey()
  if (!key) return { rows: null, rateLimited: false }

  try {
    // Tables are persisted in Supabase, so skip the fetch cache: it could otherwise keep a rate-limited failure.
    const response = await fetch(`${API_ROOT}/competitions/${competitionId}/standings`, {
      headers: { 'X-Auth-Token': key },
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    })
    if (response.status === 429) return { rows: null, rateLimited: true }
    if (!response.ok) return { rows: null, rateLimited: false }
    const data = (await response.json()) as FootballDataStandingsResponse
    if (!Array.isArray(data?.standings)) return { rows: null, rateLimited: false }
    const rows = data.standings
      .filter((standing) => (standing?.type ?? 'TOTAL') === 'TOTAL')
      .flatMap((standing) => standing.table ?? [])
      .flatMap((row) => {
        const teamId = row?.team?.id
        if (!Number.isSafeInteger(teamId) || !isCount(row.playedGames) || !isCount(row.goalsFor) || !isCount(row.goalsAgainst)) return []
        return [{ teamId: Number(teamId), played: row.playedGames, goalsFor: row.goalsFor, goalsAgainst: row.goalsAgainst }]
      })
    const remaining = Number(response.headers.get('x-requests-available-minute'))
    return { rows: rows.length > 0 ? rows : null, rateLimited: Number.isFinite(remaining) && remaining <= 0 }
  } catch {
    return { rows: null, rateLimited: false }
  }
}

function isLeagueTableRows(value: unknown): value is LeagueTableRow[] {
  return Array.isArray(value) && value.every((row) =>
    row && typeof row === 'object'
    && Number.isSafeInteger(row.teamId) && isCount(row.played) && isCount(row.goalsFor) && isCount(row.goalsAgainst),
  )
}

async function fetchCompetitionTables(matches: FootballDataMatch[]) {
  const competitionIds = [...new Set(matches.flatMap((match) =>
    UPCOMING_STATUS.test(String(match?.status ?? '')) && Number.isSafeInteger(match.competition?.id) ? [Number(match.competition?.id)] : [],
  ))]
  const tables = new Map<number, LeagueTableRow[] | null>()
  if (competitionIds.length === 0) return tables

  const admin = createAdminClient()
  const { data: storedRows } = await admin
    .from('lagobet_league_tables')
    .select('competition_id, rows, updated_at')
    .eq('provider', TABLE_PROVIDER)
    .in('competition_id', competitionIds)
  const staleBefore = Date.now() - STANDINGS_CACHE_SECONDS * 1000
  const freshIds = new Set<number>()
  for (const stored of storedRows ?? []) {
    const id = Number(stored.competition_id)
    if (!isLeagueTableRows(stored.rows)) continue
    tables.set(id, stored.rows)
    if (new Date(stored.updated_at).getTime() > staleBefore) freshIds.add(id)
  }

  // Missing tables first, then the oldest stale ones; fetched one at a time so a burst cannot trip the per-minute limit.
  const toRefresh = competitionIds
    .filter((id) => !freshIds.has(id))
    .sort((left, right) => Number(tables.has(left)) - Number(tables.has(right)))
    .slice(0, MAX_TABLE_REFRESHES_PER_RUN)
  const refreshed: { provider: string; competition_id: number; rows: LeagueTableRow[]; updated_at: string }[] = []
  for (const id of toRefresh) {
    const { rows, rateLimited } = await fetchCompetitionTable(id)
    if (rows) {
      tables.set(id, rows)
      refreshed.push({ provider: TABLE_PROVIDER, competition_id: id, rows, updated_at: new Date().toISOString() })
    }
    if (rateLimited) break
  }
  if (refreshed.length > 0) {
    await admin.from('lagobet_league_tables').upsert(refreshed, { onConflict: 'provider,competition_id' })
  }
  return tables
}

function modelMarkets(match: FootballDataMatch, tables: Map<number, LeagueTableRow[] | null>) {
  const competitionId = match.competition?.id
  const homeId = match.homeTeam?.id
  const awayId = match.awayTeam?.id
  if (!Number.isSafeInteger(competitionId) || !Number.isSafeInteger(homeId) || !Number.isSafeInteger(awayId)) return []
  const table = tables.get(Number(competitionId))
  const goals = table ? expectedGoals(table, Number(homeId), Number(awayId)) : null
  return goals ? buildModelMarkets(goals.home, goals.away) : []
}

function withModelOdds(event: FootballDataEvent, markets: OddsMarket[]): FootballDataEvent {
  if (event.status !== 'open' || markets.length === 0) return event
  const result = (outcome: string) => markets.find((market) => market.market_id === 1 && market.outcome === outcome)?.odds ?? null
  return { ...event, odds_home: result('Home'), odds_draw: result('Draw'), odds_away: result('Away'), odds_markets: markets }
}

function mapMatch(match: FootballDataMatch): FootballDataEvent | null {
  if (!match || typeof match !== 'object') return null
  const id = match.id
  const home = (match.homeTeam?.name ?? match.homeTeam?.shortName ?? '').trim()
  const away = (match.awayTeam?.name ?? match.awayTeam?.shortName ?? '').trim()
  const kickoff = new Date(typeof match.utcDate === 'string' ? match.utcDate : '')
  const status = typeof match.status === 'string' ? match.status : ''
  const isLive = LIVE_STATUS.test(status)
  if (!Number.isSafeInteger(id) || !id || !home || !away || !Number.isFinite(kickoff.getTime())) return null
  if (!isLive && (!UPCOMING_STATUS.test(status) || kickoff.getTime() <= Date.now())) return null

  const minuteValue = match.minute
  const minute = typeof minuteValue === 'number' && Number.isFinite(minuteValue)
    ? Math.max(0, Math.floor(minuteValue))
    : typeof minuteValue === 'string' && /^\d+$/.test(minuteValue)
      ? Number(minuteValue)
      : null
  const fullTime = match.score?.fullTime

  return {
    id: `${PROVIDER_PREFIX}${id}`,
    sport: 'football',
    competition: match.competition?.name?.trim() || 'Soka',
    home_team: home,
    away_team: away,
    starts_at: kickoff.toISOString(),
    status: isLive ? 'live' : 'open',
    minute,
    home_score: isLive && validScore(fullTime?.home) ? fullTime.home : null,
    away_score: isLive && validScore(fullTime?.away) ? fullTime.away : null,
    odds_home: null,
    odds_draw: null,
    odds_away: null,
    odds_markets: [],
  }
}

export async function getFootballDataEvents() {
  if (!footballDataKey()) {
    return { events: [] as FootballDataEvent[], status: 'missing_key' as const }
  }

  const response = await fetchFootballData<FootballDataMatchesResponse>(`/matches?dateFrom=${isoDate(0)}&dateTo=${isoDate(FIXTURE_WINDOW_DAYS)}`)
  if (!Array.isArray(response?.matches)) {
    return { events: [] as FootballDataEvent[], status: 'unavailable' as const }
  }

  const tables = await fetchCompetitionTables(response.matches)
  const eventsById = new Map<string, FootballDataEvent>()
  for (const match of response.matches) {
    const event = mapMatch(match)
    if (event) eventsById.set(event.id, withModelOdds(event, modelMarkets(match, tables)))
  }
  const events = [...eventsById.values()].sort((left, right) => {
    if (left.status !== right.status) return left.status === 'live' ? -1 : 1
    return new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
  })
  if (events.length === 0) return { events: [] as FootballDataEvent[], status: 'empty' as const }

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
    if (error || !data) return { events: [] as FootballDataEvent[], status: 'unavailable' as const }

    const ids = new Map(data.map((event) => [event.provider_event_id, event.id]))
    const savedEvents = events.flatMap((event) => {
      const id = ids.get(event.id)
      return id ? [{ ...event, id }] : []
    })
    return { events: savedEvents, status: savedEvents.length > 0 ? 'ready' as const : 'unavailable' as const }
  } catch {
    return { events: [] as FootballDataEvent[], status: 'unavailable' as const }
  }
}

export function hasFootballDataKey() {
  return Boolean(footballDataKey())
}

export async function fetchFootballDataFinalScores(events: StoredFootballDataEvent[]) {
  if (!footballDataKey() || events.length === 0) return []

  const eventIdByMatch = new Map(events.flatMap((event) => {
    const matchId = event.provider_event_id.slice(PROVIDER_PREFIX.length)
    return /^\d+$/.test(matchId) ? [[matchId, event.id] as const] : []
  }))
  const matchIds = [...eventIdByMatch.keys()].slice(0, MAX_RESULT_IDS)
  if (matchIds.length === 0) return []

  const response = await fetchFootballData<FootballDataMatchesResponse>(`/matches?ids=${matchIds.join(',')}`, RESULT_CACHE_SECONDS)
  if (!Array.isArray(response?.matches)) return []

  return response.matches.flatMap((match) => {
    const eventId = eventIdByMatch.get(String(match?.id ?? ''))
    const fullTime = match?.score?.fullTime
    const halfTime = match?.score?.halfTime
    if (!eventId || !FINISHED_STATUS.test(String(match.status ?? '')) || !validScore(fullTime?.home) || !validScore(fullTime?.away)) return []
    const halftimeScore = validScore(halfTime?.home) && validScore(halfTime?.away) ? `${halfTime.home}-${halfTime.away}` : null
    return [{ eventId, score: `${fullTime.home}-${fullTime.away}`, halftimeScore }]
  })
}
