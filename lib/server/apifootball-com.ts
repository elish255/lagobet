import { createHash } from 'node:crypto'
import { unstable_cache } from 'next/cache'
import { MAX_CORRECT_SCORE_ODDS } from '@/lib/markets'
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

export type ApiFootballComEvent = {
  match_id?: string | number
  match_date?: string
  match_time?: string
  match_status?: string
  match_live?: string | number | boolean
  league_name?: string
  match_hometeam_name?: string
  match_awayteam_name?: string
  match_hometeam_score?: string | number
  match_awayteam_score?: string | number
  match_hometeam_halftime_score?: string | number
  match_awayteam_halftime_score?: string | number
  live_odds?: ApiFootballComLiveOdd[]
}

type ApiFootballComLiveOdd = {
  odd_name?: string
  suspended?: string
  type?: string
  value?: string | number
  handicap?: string
}

type ApiFootballComOdds = Record<string, unknown> & {
  match_id?: string | number
  odd_date?: string
}

const API_ROOT = 'https://apiv3.apifootball.com'
const API_CACHE_SECONDS = 6 * 60 * 60
const LIVE_CACHE_SECONDS = 30 * 60
export const FOOTBALL_FEED_CACHE_TAG = 'football-feed'
const LIVE_STATUSES = /live|half.?time|extra.?time|penalt|in.?play/i
const FINISHED_STATUSES = /finished|full.?time|after\s*(extra\s*time|penalt)|cancel|postpon|abandon|awarded|not\s*played/i

export function getApiFootballComKey() {
  return process.env.APIFOOTBAL_KEY
    || process.env.APIFOOTBALL_KEY
    || process.env.APIFOOTBAL
    || process.env.APIFOOTBALL
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isApiError(value: unknown) {
  if (Array.isArray(value)) {
    return value.some((item) => isRecord(item) && ('error' in item || 'errors' in item))
  }
  return isRecord(value) && ('error' in value || 'errors' in value)
}

export async function fetchApiFootballCom<T>(params: Record<string, string>, revalidateSeconds = API_CACHE_SECONDS): Promise<T | null> {
  const key = getApiFootballComKey()
  if (!key) return null

  const sortedParams = Object.entries(params).sort(([left], [right]) => left.localeCompare(right))
  const queryKey = JSON.stringify(sortedParams)
  const keyFingerprint = createHash('sha256').update(key).digest('hex')

  try {
    const getCachedResponse = unstable_cache(
      async () => {
        const query = new URLSearchParams(sortedParams)
        query.set('APIkey', key)
        const response = await fetch(`${API_ROOT}/?${query.toString()}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(8_000),
        })
        if (!response.ok) throw new Error('API-Football request failed')

        const data: unknown = await response.json()
        if (isApiError(data)) throw new Error('API-Football returned an error')
        return data as T
      },
      ['apifootball-com', keyFingerprint, queryKey, String(revalidateSeconds)],
      { revalidate: revalidateSeconds, tags: [FOOTBALL_FEED_CACHE_TAG] },
    )
    return await getCachedResponse()
  } catch {
    return null
  }
}

function parseOdds(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 1 && parsed <= 1000 ? parsed : null
}

function parseCorrectScoreOdds(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 1 && parsed <= MAX_CORRECT_SCORE_ODDS ? parsed : null
}

function parseScore(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 999 ? parsed : null
}

function matchId(value: unknown) {
  const id = String(value ?? '').trim()
  return /^\d+$/.test(id) ? id : null
}

function oddsByMatchId(records: ApiFootballComOdds[]) {
  const marketsByMatch = new Map<string, Map<string, FootballMarket>>()
  const sorted = [...records].sort((left, right) => Date.parse(String(right.odd_date ?? '')) - Date.parse(String(left.odd_date ?? '')))

  for (const record of sorted) {
    const id = matchId(record.match_id)
    if (!id) continue
    const markets = marketsByMatch.get(id) ?? new Map<string, FootballMarket>()
    const addMarket = (marketId: number, marketName: string, outcome: string, value: unknown) => {
      const odds = parseOdds(value)
      if (!odds || !outcome) return
      const key = `${marketId}:${outcome}`
      if (!markets.has(key)) markets.set(key, { market_id: marketId, market_name: marketName, outcome, odds })
    }

    addMarket(1, 'Match Result (1X2)', 'Home', record.odd_1)
    addMarket(1, 'Match Result (1X2)', 'Draw', record.odd_x)
    addMarket(1, 'Match Result (1X2)', 'Away', record.odd_2)
    addMarket(12, 'Double Chance', 'Home or Draw', record.odd_1x)
    addMarket(12, 'Double Chance', 'Home or Away', record.odd_12)
    addMarket(12, 'Double Chance', 'Draw or Away', record.odd_x2)
    addMarket(8, 'Both Teams To Score (BTTS)', 'Yes', record.bts_yes)
    addMarket(8, 'Both Teams To Score (BTTS)', 'No', record.bts_no)

    for (const [field, value] of Object.entries(record)) {
      const total = /^([ou])\+(\d+(?:\.\d+)?)$/i.exec(field)
      if (total) {
        const side = total[1].toLowerCase() === 'o' ? 'Over' : 'Under'
        addMarket(5, 'Goals Over/Under', `${side} ${total[2]}`, value)
        continue
      }

      const handicap = /^ah([+-]?\d+(?:\.\d+)?)_(1|2)$/i.exec(field)
      if (handicap) {
        const team = handicap[2] === '1' ? 'Home' : 'Away'
        addMarket(101, 'Asian Handicap', `${team} ${handicap[1]}`, value)
      }
    }

    marketsByMatch.set(id, markets)
  }

  return new Map([...marketsByMatch].map(([id, markets]) => [id, [...markets.values()].slice(0, 180)]))
}

function liveOddsMarkets(odds: ApiFootballComLiveOdd[] | undefined): FootballMarket[] {
  const markets = new Map<string, FootballMarket>()
  const marketIdFor = (name: string) => {
    let hash = 0
    for (const character of name.toLowerCase()) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
    return (hash % 8000) + 1000
  }
  for (const item of odds ?? []) {
    if (item.suspended?.toLowerCase() === 'yes') continue
    const name = item.odd_name?.trim() ?? ''
    const type = item.type?.trim() ?? ''
    const price = /correct score|exact score/i.test(name) ? parseCorrectScoreOdds(item.value) : parseOdds(item.value)
    if (!name || !type || !price) continue

    let marketId: number
    let marketName = name
    let outcome = type
    if (/1x2|match result|match winner|full.?time result/i.test(name)) {
      const side = type.toLowerCase()
      const result = ['1', 'home', 'home team'].includes(side)
        ? 'Home'
        : ['x', 'draw', 'tie'].includes(side)
          ? 'Draw'
          : ['2', 'away', 'away team'].includes(side)
            ? 'Away'
            : null
      if (!result) continue
      marketId = 1
      marketName = 'Match Result (1X2)'
      outcome = result
    } else if (/correct score|exact score/i.test(name)) {
      marketId = 10
      marketName = 'Correct Score'
      outcome = type.replace(/[-–]/g, ':').replace(/\s+/g, '')
    } else if (/double chance/i.test(name)) {
      marketId = 12
      marketName = 'Double Chance'
    } else if (/both teams to score|\bbtts\b/i.test(name)) {
      marketId = 8
      marketName = 'Both Teams To Score (BTTS)'
    } else if (/over.?under|total goals|goal line/i.test(name)) {
      const selection = /^(over|under)\s+(\d+(?:\.\d+)?)$/i.exec(type)
      const line = selection?.[2] ?? item.handicap?.match(/\d+(?:\.\d+)?/)?.[0]
      const side = selection?.[1] ?? /\bover\b/i.exec(type)?.[0] ?? (/\bunder\b/i.test(type) ? 'Under' : null)
      if (!line || !side) continue
      marketId = 5
      marketName = 'Goals Over/Under'
      outcome = `${side[0].toUpperCase()}${side.slice(1).toLowerCase()} ${line}`
    } else if (/handicap|spread/i.test(name)) {
      marketId = 101
      marketName = /asian/i.test(name) ? 'Asian Handicap' : 'Handicap'
    } else {
      marketId = marketIdFor(name)
    }

    const key = `${marketId}:${outcome}`
    if (!markets.has(key)) markets.set(key, { market_id: marketId, market_name: marketName, outcome, odds: price })
  }
  return [...markets.values()]
}

function isLiveFixture(fixture: ApiFootballComEvent) {
  const status = String(fixture.match_status ?? '').trim()
  const liveFlag = String(fixture.match_live ?? '').toLowerCase()
  if (FINISHED_STATUSES.test(status)) return false
  return liveFlag === '1' || liveFlag === 'true' || LIVE_STATUSES.test(status) || /^\d{1,3}(?:\+\d{1,2})?'?$/.test(status)
}

function eventKickoff(fixture: ApiFootballComEvent) {
  const date = fixture.match_date?.trim() ?? ''
  const time = fixture.match_time?.trim() ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) return null
  const [hour, minute] = time.split(':')
  const parsed = new Date(`${date}T${hour.padStart(2, '0')}:${minute}:00+03:00`)
  return Number.isFinite(parsed.getTime()) ? parsed : null
}

function mapFixture(fixture: ApiFootballComEvent, markets: FootballMarket[], now: number): FootballEvent | null {
  const id = matchId(fixture.match_id)
  const home = fixture.match_hometeam_name?.trim()
  const away = fixture.match_awayteam_name?.trim()
  const kickoff = eventKickoff(fixture)
  if (!id || !home || !away || !kickoff || FINISHED_STATUSES.test(fixture.match_status ?? '')) return null

  const live = isLiveFixture(fixture)
  if (!live && kickoff.getTime() <= now) return null
  const homeOdds = markets.find((market) => market.market_id === 1 && market.outcome === 'Home')?.odds ?? null
  const drawOdds = markets.find((market) => market.market_id === 1 && market.outcome === 'Draw')?.odds ?? null
  const awayOdds = markets.find((market) => market.market_id === 1 && market.outcome === 'Away')?.odds ?? null
  const minute = live ? Number.parseInt(String(fixture.match_status ?? '').replace(/\D.*$/, ''), 10) : NaN

  return {
    id: `apifootball:${id}`,
    sport: 'football',
    competition: fixture.league_name?.trim() || 'Soka',
    home_team: home,
    away_team: away,
    starts_at: kickoff.toISOString(),
    status: live ? 'live' : 'open',
    minute: Number.isFinite(minute) ? minute : null,
    home_score: live ? parseScore(fixture.match_hometeam_score) : null,
    away_score: live ? parseScore(fixture.match_awayteam_score) : null,
    odds_home: homeOdds,
    odds_draw: drawOdds,
    odds_away: awayOdds,
    odds_markets: markets,
  }
}

function recordsFromLiveResponse(payload: unknown): ApiFootballComEvent[] {
  const values = Array.isArray(payload) ? payload : isRecord(payload) ? Object.values(payload) : []
  return values.filter((value): value is ApiFootballComEvent => isRecord(value) && Boolean(matchId(value.match_id)))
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

export async function getFootballEvents(): Promise<{ events: FootballEvent[]; status: FootballFeedStatus }> {
  if (!getApiFootballComKey()) return { events: [], status: 'missing_key' }

  const dates = Array.from({ length: 2 }, (_, offset) => darEsSalaamDate(offset))
  const [fixturesByDate, oddsByDate, liveResponse] = await Promise.all([
    Promise.all(dates.map((date) => fetchApiFootballCom<ApiFootballComEvent[]>({
      action: 'get_events', from: date, to: date, timezone: 'Africa/Dar_es_Salaam',
    }))),
    Promise.all(dates.map((date) => fetchApiFootballCom<ApiFootballComOdds[]>({
      action: 'get_odds', from: date, to: date,
    }))),
    fetchApiFootballCom<unknown>({ action: 'get_live_odds_commnets' }, LIVE_CACHE_SECONDS),
  ])

  const successfulResponses = [...fixturesByDate, ...oddsByDate].some((response) => response !== null) || liveResponse !== null
  if (!successfulResponses) return { events: [], status: 'unavailable' }

  const oddsMarketsByMatch = oddsByMatchId(oddsByDate.flatMap((response) => Array.isArray(response) ? response : []))
  const now = Date.now()
  const eventsById = new Map<string, FootballEvent>()
  for (const fixture of fixturesByDate.flatMap((response) => Array.isArray(response) ? response : [])) {
    const id = matchId(fixture.match_id)
    if (!id) continue
    const preMatchMarkets = oddsMarketsByMatch.get(id) ?? []
    const markets = [...preMatchMarkets, ...liveOddsMarkets(fixture.live_odds)]
    const event = mapFixture(fixture, markets, now)
    if (event) eventsById.set(event.id, event)
  }
  for (const fixture of recordsFromLiveResponse(liveResponse)) {
    const id = matchId(fixture.match_id)
    if (!id) continue
    const markets = [...(oddsMarketsByMatch.get(id) ?? []), ...liveOddsMarkets(fixture.live_odds)]
    const event = mapFixture(fixture, markets, now)
    if (event) eventsById.set(event.id, event)
  }

  const sortedEvents = [...eventsById.values()].sort((left, right) => {
    if (left.status !== right.status) return left.status === 'live' ? -1 : 1
    return new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
  })
  if (sortedEvents.length === 0) return { events: [], status: 'empty' }

  try {
    const admin = createAdminClient()
    const nowIso = new Date(now).toISOString()
    const rows = sortedEvents.map((event) => ({
      provider_event_id: event.id,
      sport: 'football',
      competition: event.competition,
      home_team: event.home_team,
      away_team: event.away_team,
      starts_at: event.starts_at,
      status: event.status,
      minute: event.minute ?? null,
      home_score: event.home_score ?? null,
      away_score: event.away_score ?? null,
      odds_home: event.odds_home,
      odds_draw: event.odds_draw,
      odds_away: event.odds_away,
      odds_markets: event.odds_markets,
      is_active: (event.status === 'open' || event.status === 'live') && event.odds_markets.length > 0,
      is_demo: false,
      updated_at: nowIso,
    }))
    const { data: savedEvents, error } = await admin
      .from('lagobet_events')
      .upsert(rows, { onConflict: 'provider_event_id' })
      .select('id, provider_event_id')
    if (error || !savedEvents) return { events: [], status: 'unavailable' }

    const { data: staleEvents } = await admin
      .from('lagobet_events')
      .select('id, provider_event_id')
      .eq('sport', 'football')
      .eq('is_demo', false)
      .eq('status', 'open')
      .like('provider_event_id', 'apifootball:%')
    const refreshedIds = new Set(sortedEvents.map((event) => event.id))
    const staleIds = (staleEvents ?? [])
      .filter((event) => !refreshedIds.has(event.provider_event_id))
      .map((event) => event.id)
    if (staleIds.length) {
      await admin.from('lagobet_events').update({ is_active: false, updated_at: nowIso }).in('id', staleIds)
    }
    await admin
      .from('lagobet_events')
      .update({ is_active: false, updated_at: nowIso })
      .eq('sport', 'football')
      .eq('is_demo', false)
      .eq('status', 'open')
      .like('provider_event_id', 'apisports:%')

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
