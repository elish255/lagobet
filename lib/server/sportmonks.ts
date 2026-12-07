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
  odds_home: number | null
  odds_draw: number | null
  odds_away: number | null
  odds_markets: FootballMarket[]
}

export type FootballFeedStatus = 'ready' | 'missing_key' | 'unavailable' | 'empty'

type SportmonksParticipant = {
  id?: number
  name?: string
  meta?: { location?: string }
}

type SportmonksOdds = {
  id?: number
  market_id?: number
  label?: string
  value?: string | number
  name?: string
  market?: { id?: number; name?: string; developer_name?: string }
}

type SportmonksPeriod = {
  minutes?: number
  ticking?: boolean
}

type SportmonksScore = {
  description?: string
  score?: { goals?: number; participant?: string }
}

type SportmonksFixture = {
  id?: number
  league?: { name?: string }
  state?: { id?: number; name?: string; short_name?: string }
  participants?: SportmonksParticipant[]
  periods?: SportmonksPeriod[]
  scores?: SportmonksScore[]
  odds?: SportmonksOdds[]
  starting_at?: string
  has_odds?: boolean
}

type SportmonksResponse<T> = {
  data?: T
  message?: string
  pagination?: { has_more?: boolean }
  meta?: { pagination?: { has_more?: boolean } }
}

const API_ROOT = 'https://api.sportmonks.com/v3/football'
const API_CACHE_SECONDS = 60
const LIVE_STATES = new Set([2, 3, 4, 6, 7, 13])
const CLOSED_STATES = new Set([5, 8, 9, 10, 11, 12, 14])

async function deactivateSportmonksEvents() {
  try {
    const admin = createAdminClient()
    const { error } = await admin
      .from('lagobet_events')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('sport', 'football')
      .eq('is_demo', false)
      .not('provider_event_id', 'is', null)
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

async function fetchSportmonks<T>(path: string): Promise<SportmonksResponse<T> | null> {
  const token = process.env.SPORTMONKS_API_TOKEN
  if (!token) return null

  try {
    const url = new URL(`${API_ROOT}${path}`)
    url.searchParams.set('api_token', token)
    const response = await fetch(url, { next: { revalidate: API_CACHE_SECONDS }, signal: AbortSignal.timeout(8_000) })
    if (!response.ok) return null
    const data = (await response.json()) as SportmonksResponse<T>
    if (!data || typeof data !== 'object' || !Array.isArray(data.data)) return null
    return data
  } catch {
    return null
  }
}

function normalizedOdds(odds: SportmonksOdds[] | undefined) {
  const markets = new Map<string, FootballMarket>()
  for (const odd of odds ?? []) {
    const marketId = odd.market?.id ?? odd.market_id
    const marketName = odd.market?.name ?? odd.market?.developer_name ?? odd.name
    const outcome = String(odd.label ?? odd.value ?? '').trim()
    const value = Number(odd.value)
    if (!marketId || !marketName || !outcome || !Number.isFinite(value) || value <= 1 || value > 1000) continue
    const key = `${marketId}:${outcome}`
    if (!markets.has(key)) markets.set(key, { market_id: marketId, market_name: marketName, outcome, odds: value })
  }

  const allMarkets = [...markets.values()]
  const matchResultMarket = allMarkets.filter((market) => /1x2|match result|full.?time result|winner/i.test(market.market_name))
  const outcomeOdds = (aliases: string[]) => matchResultMarket.find((market) => aliases.includes(market.outcome.toLowerCase()))?.odds ?? null

  return {
    odds_home: outcomeOdds(['home', '1', '1 (home)']),
    odds_draw: outcomeOdds(['draw', 'x']),
    odds_away: outcomeOdds(['away', '2', '2 (away)']),
    odds_markets: allMarkets,
  }
}

function liveMinute(periods: SportmonksPeriod[] | undefined) {
  const activePeriod = periods?.find((period) => period.ticking && Number.isFinite(period.minutes))
  const latestMinute = Math.max(...(periods ?? []).map((period) => period.minutes ?? -1))
  const minute = activePeriod?.minutes ?? (latestMinute >= 0 ? latestMinute : null)
  return minute === null ? null : Math.floor(minute)
}

export function footballMatchKey(homeTeam: string, awayTeam: string) {
  return `${homeTeam.trim().toLowerCase()}|${awayTeam.trim().toLowerCase()}`
}

function fixtureTeams(fixture: SportmonksFixture) {
  const participants = fixture.participants ?? []
  const home = participants.find((participant) => participant.meta?.location?.toLowerCase() === 'home') ?? participants[0]
  const away = participants.find((participant) => participant.meta?.location?.toLowerCase() === 'away') ?? participants[1]
  if (!home?.name || !away?.name) return null
  return { home: home.name, away: away.name }
}

export type LiveMatchState = {
  minute: number | null
  home_score: number | null
  away_score: number | null
}

function currentScore(scores: SportmonksScore[] | undefined, side: 'home' | 'away') {
  return scores?.find((score) => score.description === 'CURRENT' && score.score?.participant === side)?.score?.goals ?? null
}

export async function getSportmonksLiveMatches(): Promise<Map<string, LiveMatchState>> {
  const matches = new Map<string, LiveMatchState>()
  const include = encodeURIComponent('participants;periods;scores')
  const response = await fetchSportmonks<SportmonksFixture[]>(`/livescores/inplay?include=${include}`)
  for (const fixture of response?.data ?? []) {
    const teams = fixtureTeams(fixture)
    if (!teams) continue
    matches.set(footballMatchKey(teams.home, teams.away), {
      minute: liveMinute(fixture.periods),
      home_score: currentScore(fixture.scores, 'home'),
      away_score: currentScore(fixture.scores, 'away'),
    })
  }
  return matches
}

export async function syncLiveMatchStates(matches: Map<string, LiveMatchState>) {
  try {
    const admin = createAdminClient()
    const { data: liveEvents, error } = await admin
      .from('lagobet_events')
      .select('id, home_team, away_team')
      .eq('status', 'live')
      .eq('is_demo', false)
    if (error || !liveEvents) return

    await Promise.all(
      liveEvents.map((event) => {
        const state = matches.get(footballMatchKey(event.home_team, event.away_team))
        return admin
          .from('lagobet_events')
          .update({
            minute: state?.minute ?? null,
            home_score: state?.home_score ?? null,
            away_score: state?.away_score ?? null,
          })
          .eq('id', event.id)
      }),
    )
  } catch {
    return
  }
}

function mapFixture(fixture: SportmonksFixture): FootballEvent | null {
  const id = fixture.id
  const startsAtValue = fixture.starting_at
  if (!id || !startsAtValue) return null

  const teams = fixtureTeams(fixture)
  if (!teams) return null

  const parsedDate = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(startsAtValue) ? startsAtValue : `${startsAtValue.replace(' ', 'T')}Z`)
  if (!Number.isFinite(parsedDate.getTime())) return null

  const stateId = fixture.state?.id ?? 1
  const stateName = `${fixture.state?.short_name ?? ''} ${fixture.state?.name ?? ''}`.toLowerCase()
  const isLive = LIVE_STATES.has(stateId) || /live|half time|in play|extra time|penalt/i.test(stateName)
  if (!isLive && (CLOSED_STATES.has(stateId) || parsedDate.getTime() < Date.now())) return null

  return {
    id: `football:${id}`,
    sport: 'football',
    competition: fixture.league?.name ?? 'Soka',
    home_team: teams.home,
    away_team: teams.away,
    starts_at: parsedDate.toISOString(),
    status: isLive ? 'live' : 'open',
    minute: isLive ? liveMinute(fixture.periods) : null,
    ...normalizedOdds(fixture.odds),
  }
}

export async function getFootballEvents(): Promise<{ events: FootballEvent[]; status: FootballFeedStatus }> {
  if (!process.env.SPORTMONKS_API_TOKEN) {
    await deactivateSportmonksEvents()
    return { events: [], status: 'missing_key' }
  }

  const dates = Array.from({ length: 7 }, (_, offset) => darEsSalaamDate(offset))
  const responses = await Promise.all(dates.map((date) => {
    const encodedDate = encodeURIComponent(date)
    const include = encodeURIComponent('participants;league;state;periods;odds.market')
    return fetchSportmonks<SportmonksFixture[]>(`/fixtures/date/${encodedDate}?include=${include}&per_page=50`)
  }))

  if (responses.every((response) => response === null)) {
    await deactivateSportmonksEvents()
    return { events: [], status: 'unavailable' }
  }

  const eventsById = new Map<string, FootballEvent>()
  for (const response of responses) {
    for (const fixture of response?.data ?? []) {
      const event = mapFixture(fixture)
      if (event) eventsById.set(event.id, event)
    }
  }

  const sortedEvents = [...eventsById.values()].sort((left, right) => {
    if (left.status !== right.status) return left.status === 'live' ? -1 : 1
    const leftHasOdds = left.odds_markets.length > 0
    const rightHasOdds = right.odds_markets.length > 0
    if (leftHasOdds !== rightHasOdds) return leftHasOdds ? -1 : 1
    return new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
  })

  if (sortedEvents.length === 0) {
    await deactivateSportmonksEvents()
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
