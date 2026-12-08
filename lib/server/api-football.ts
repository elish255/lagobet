import { createAdminClient } from '@/lib/supabase/admin'

export type FootballMarket = {
  market_id: number
  market_name: string
  outcome: string
  odds: number
}

export type FootballEvent = {
  id: string
  sport: 'football'
  competition: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open' | 'live'
  minute?: number | null
  home_score?: number | null
  away_score?: number | null
  odds_home: number | null
  odds_draw: number | null
  odds_away: number | null
  odds_markets: FootballMarket[]
}

export type FootballFeedStatus = 'ready' | 'missing_key' | 'unavailable' | 'empty'

type ApiFootballFixture = {
  fixture?: { id?: number; date?: string; status?: { short?: string; elapsed?: number | null } }
  league?: { name?: string }
  teams?: { home?: { name?: string }; away?: { name?: string } }
  goals?: { home?: number | null; away?: number | null }
}

type ApiFootballBookmaker = {
  bets?: Array<{
    id?: number
    name?: string
    values?: Array<{ value?: string | number; odd?: string | number }>
  }>
}

type ApiFootballOddsResponse = {
  errors?: Record<string, unknown> | string[]
  response?: Array<ApiFootballFixture & { bookmakers?: ApiFootballBookmaker[] }>
}

type ApiFootballFixturesResponse = {
  errors?: Record<string, unknown> | string[]
  response?: ApiFootballFixture[]
}

type OutcomeOdds = { home: number; draw: number | null; away: number }

const API_ROOT = 'https://v3.football.api-sports.io'
// The Free plan allows 100 requests/day: 3 days x 2 endpoints every 12h plus 2 live endpoints every 40min stays near 84.
const API_CACHE_SECONDS = 43200
const LIVE_CACHE_SECONDS = 2400
const FIXTURE_DAYS = 3
const LIVE_STATUSES = new Set(['1H', 'HT', '2H', 'ET', 'P', 'BT', 'LIVE', 'INT', 'SUSP'])

async function deactivateApiEvents() {
  try {
    const admin = createAdminClient()
    const { error } = await admin
      .from('lagobet_events')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('sport', 'football')
      .eq('is_demo', false)
      .or('provider_event_id.like.apisports:%,provider_event_id.like.football:%')
    return !error
  } catch {
    return false
  }
}

function darEsSalaamDate(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Dar_es_Salaam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  const date = new Date(Date.UTC(Number(part('year')), Number(part('month')) - 1, Number(part('day')) + offsetDays))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

async function fetchApi<T extends { errors?: Record<string, unknown> | string[] }>(path: string, revalidateSeconds = API_CACHE_SECONDS): Promise<T | null> {
  const key = process.env.API_FOOTBALL_KEY
  if (!key) return null

  try {
    const response = await fetch(`${API_ROOT}${path}`, {
      headers: { 'x-apisports-key': key },
      next: { revalidate: revalidateSeconds },
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) return null

    const data = (await response.json()) as T
    if (data.errors && Object.keys(data.errors).length > 0) return null
    return data
  } catch {
    return null
  }
}

function parseOutcomeOdds(bookmakers: ApiFootballBookmaker[] | undefined): OutcomeOdds | null {
  for (const bookmaker of bookmakers ?? []) {
    const market = bookmaker.bets?.find((bet) => bet.id === 1 || bet.name?.toLowerCase() === 'match winner')
    const values = market?.values ?? []
    const oddFor = (outcome: 'home' | 'draw' | 'away') => {
      const aliases: Record<typeof outcome, string[]> = {
        home: ['home', '1'],
        draw: ['draw', 'x'],
        away: ['away', '2'],
      }
      const value = values.find((item) => aliases[outcome].includes(String(item.value ?? '').trim().toLowerCase()))?.odd
      const parsed = Number(value)
      return Number.isFinite(parsed) && parsed > 1 && parsed <= 1000 ? parsed : null
    }
    const home = oddFor('home')
    const draw = oddFor('draw')
    const away = oddFor('away')
    if (home !== null && away !== null) return { home, draw, away }
  }
  return null
}

function parseMarketOdds(bookmakers: ApiFootballBookmaker[] | undefined): FootballMarket[] {
  const markets = new Map<string, FootballMarket>()
  for (const bookmaker of bookmakers ?? []) {
    for (const market of bookmaker.bets ?? []) {
      if (!market.id || !market.name) continue
      for (const entry of market.values ?? []) {
        const outcome = String(entry.value ?? '').trim()
        const odds = Number(entry.odd)
        if (!outcome || !Number.isFinite(odds) || odds <= 1 || odds > 1000) continue
        const key = `${market.id}:${outcome}`
        if (!markets.has(key)) markets.set(key, { market_id: market.id, market_name: market.name, outcome, odds })
      }
    }
  }
  return [...markets.values()].slice(0, 180)
}

function mapOdds(
  response: ApiFootballOddsResponse['response'],
  fixtures: Map<number, ApiFootballFixture>,
  status: FootballEvent['status'],
) {
  return (response ?? []).flatMap((item): FootballEvent[] => {
    const fixtureId = item.fixture?.id
    const fixture = fixtureId ? fixtures.get(fixtureId) ?? item : undefined
    const home = fixture?.teams?.home?.name
    const away = fixture?.teams?.away?.name
    const startsAt = fixture?.fixture?.date ?? item.fixture?.date
    const fixtureStatus = fixture?.fixture?.status?.short
    const isLive = status === 'live' || LIVE_STATUSES.has(fixtureStatus ?? '')
    const odds = parseOutcomeOdds(item.bookmakers)
    const oddsMarkets = parseMarketOdds(item.bookmakers)
    if (!fixtureId || !home || !away || !startsAt || (!odds && oddsMarkets.length === 0)) return []
    if (!isLive && !['NS', 'TBD'].includes(fixtureStatus ?? '')) return []

    return [{
      id: `apisports:${fixtureId}`,
      sport: 'football',
      competition: item.league?.name ?? fixture?.league?.name ?? 'Soka',
      home_team: home,
      away_team: away,
      starts_at: startsAt,
      status: isLive ? 'live' : 'open',
      minute: isLive ? (fixture?.fixture?.status?.elapsed ?? null) : null,
      home_score: isLive ? (fixture?.goals?.home ?? null) : null,
      away_score: isLive ? (fixture?.goals?.away ?? null) : null,
      odds_home: odds?.home ?? null,
      odds_draw: odds?.draw ?? null,
      odds_away: odds?.away ?? null,
      odds_markets: oddsMarkets,
    }]
  })
}

function mapScheduledFixture(fixture: ApiFootballFixture): FootballEvent | null {
  const fixtureId = fixture.fixture?.id
  const home = fixture.teams?.home?.name
  const away = fixture.teams?.away?.name
  const startsAt = fixture.fixture?.date
  const fixtureStatus = fixture.fixture?.status?.short
  if (!fixtureId || !home || !away || !startsAt || !['NS', 'TBD'].includes(fixtureStatus ?? '')) return null
  if (!Number.isFinite(new Date(startsAt).getTime()) || new Date(startsAt).getTime() <= Date.now()) return null

  return {
    id: `apisports:${fixtureId}`,
    sport: 'football',
    competition: fixture.league?.name ?? 'Soka',
    home_team: home,
    away_team: away,
    starts_at: startsAt,
    status: 'open',
    odds_home: null,
    odds_draw: null,
    odds_away: null,
    odds_markets: [],
  }
}

export async function getFootballEvents(): Promise<{ events: FootballEvent[]; status: FootballFeedStatus }> {
  if (!process.env.API_FOOTBALL_KEY) {
    await deactivateApiEvents()
    return { events: [], status: 'missing_key' }
  }

  const dates = Array.from({ length: FIXTURE_DAYS }, (_, offset) => darEsSalaamDate(offset))
  const [upcomingByDate, live, fixturesByDate, liveFixtures] = await Promise.all([
    Promise.all(dates.map((date) => fetchApi<ApiFootballOddsResponse>(`/odds?date=${date}&timezone=Africa%2FDar_es_Salaam`))),
    fetchApi<ApiFootballOddsResponse>('/odds/live?bet=1', LIVE_CACHE_SECONDS),
    Promise.all(dates.map((date) => fetchApi<ApiFootballFixturesResponse>(`/fixtures?date=${date}&timezone=Africa%2FDar_es_Salaam`))),
    fetchApi<ApiFootballFixturesResponse>('/fixtures?live=all', LIVE_CACHE_SECONDS),
  ])

  if (upcomingByDate.every((result) => !result) && !live && fixturesByDate.every((result) => !result) && !liveFixtures) {
    await deactivateApiEvents()
    return { events: [], status: 'unavailable' }
  }

  const fixtureById = new Map<number, ApiFootballFixture>()
  for (const fixture of [...fixturesByDate.flatMap((result) => result?.response ?? []), ...(liveFixtures?.response ?? [])]) {
    if (fixture.fixture?.id) fixtureById.set(fixture.fixture.id, fixture)
  }

  const events = new Map<string, FootballEvent>()
  for (const result of upcomingByDate) {
    for (const event of mapOdds(result?.response, fixtureById, 'open')) events.set(event.id, event)
  }
  for (const event of mapOdds(live?.response, fixtureById, 'live')) events.set(event.id, event)
  for (const fixture of fixturesByDate.flatMap((result) => result?.response ?? [])) {
    const event = mapScheduledFixture(fixture)
    if (event && !events.has(event.id)) events.set(event.id, event)
  }

  const sortedEvents = [...events.values()].sort((left, right) => {
    if (left.status !== right.status) return left.status === 'live' ? -1 : 1
    const leftHasOdds = left.odds_markets.length > 0
    const rightHasOdds = right.odds_markets.length > 0
    if (leftHasOdds !== rightHasOdds) return leftHasOdds ? -1 : 1
    return new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
  })

  if (sortedEvents.length === 0) {
    await deactivateApiEvents()
    return { events: [], status: 'empty' }
  }

  try {
    const admin = createAdminClient()
    const now = new Date().toISOString()
    const { error: deactivateError } = await admin
      .from('lagobet_events')
      .update({ is_active: false, updated_at: now })
      .eq('sport', 'football')
      .eq('is_demo', false)
      .not('provider_event_id', 'is', null)
    if (deactivateError) return { events: [], status: 'unavailable' }
    const rows = sortedEvents.map((event) => ({
      provider_event_id: event.id,
      sport: 'football',
      competition: event.competition,
      home_team: event.home_team,
      away_team: event.away_team,
      starts_at: event.starts_at,
      status: event.status,
      odds_home: event.odds_home,
      odds_draw: event.odds_draw,
      odds_away: event.odds_away,
      odds_markets: event.odds_markets,
      is_active: (event.status === 'open' || event.status === 'live') && event.odds_markets.length > 0,
      is_demo: false,
      updated_at: now,
    }))
    const { data: savedEvents, error } = await admin
      .from('lagobet_events')
      .upsert(rows, { onConflict: 'provider_event_id' })
      .select('id, provider_event_id')
    if (error || !savedEvents) return { events: [], status: 'unavailable' }

    const eventIds = new Map(savedEvents.map((event) => [event.provider_event_id, event.id]))
    const mappedEvents = sortedEvents.flatMap((event): FootballEvent[] => {
      const id = eventIds.get(event.id)
      return id ? [{ ...event, id }] : []
    })
    if (mappedEvents.length !== sortedEvents.length) return { events: [], status: 'unavailable' }
    return { events: mappedEvents, status: 'ready' }
  } catch {
    return { events: [], status: 'unavailable' }
  }
}
