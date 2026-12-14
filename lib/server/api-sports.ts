import { getApiFootballKey } from '@/lib/server/api-football'
import { createAdminClient } from '@/lib/supabase/admin'

export type SportKey = 'afl' | 'baseball' | 'basketball' | 'formula1' | 'handball' | 'hockey' | 'mma' | 'nba' | 'nfl' | 'rugby' | 'volleyball'
export type SportsFeedStatus = 'ready' | 'missing_key' | 'unavailable' | 'empty' | 'limited'

export type SportsEvent = {
  id: string
  sport: SportKey
  competition: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open' | 'live'
  odds_home: number | null
  odds_draw: number | null
  odds_away: number | null
}

const API_CACHE_SECONDS = 21600
const MAX_EVENTS_PER_SPORT = 24
const DATE_WINDOW_DAYS = 2
const LIVE_STATUSES = new Set(['1H', 'HT', '2H', 'ET', 'P', 'BT', 'LIVE', 'INT', 'SUSP', 'IN'])

const providers: Array<{ sport: SportKey; label: string; host: string; endpoint: string }> = [
  { sport: 'afl', label: 'AFL', host: 'v1.afl.api-sports.io', endpoint: 'games' },
  { sport: 'baseball', label: 'Baseball', host: 'v1.baseball.api-sports.io', endpoint: 'games' },
  { sport: 'basketball', label: 'Basketball', host: 'v1.basketball.api-sports.io', endpoint: 'games' },
  { sport: 'handball', label: 'Handball', host: 'v1.handball.api-sports.io', endpoint: 'games' },
  { sport: 'hockey', label: 'Hockey', host: 'v1.hockey.api-sports.io', endpoint: 'games' },
  { sport: 'mma', label: 'MMA', host: 'v1.mma.api-sports.io', endpoint: 'fights' },
  { sport: 'nba', label: 'NBA', host: 'v2.nba.api-sports.io', endpoint: 'games' },
  { sport: 'nfl', label: 'NFL', host: 'v1.american-football.api-sports.io', endpoint: 'games' },
  { sport: 'rugby', label: 'Rugby', host: 'v1.rugby.api-sports.io', endpoint: 'games' },
  { sport: 'volleyball', label: 'Volleyball', host: 'v1.volleyball.api-sports.io', endpoint: 'games' },
]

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

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asObject(value: unknown) {
  return isObject(value) ? value : {}
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function eventDate(record: Record<string, unknown>) {
  const game = asObject(record.game)
  const dateValue = record.date ?? game.date
  if (typeof dateValue === 'string') return dateValue

  const date = asObject(dateValue)
  if (typeof date.start === 'string') return date.start
  if (typeof date.timestamp === 'number') return new Date(date.timestamp * 1000).toISOString()
  if (typeof date.date === 'string') {
    const time = typeof date.time === 'string' && date.time !== '00:00' ? date.time : '00:00'
    return `${date.date}T${time}:00Z`
  }

  const timestamp = game.timestamp
  return typeof timestamp === 'number' ? new Date(timestamp * 1000).toISOString() : null
}

function mapProviderEvent(record: Record<string, unknown>, sport: (typeof providers)[number]['sport'], label: string): SportsEvent | null {
  const game = asObject(record.game)
  const teams = asObject(record.teams)
  const home = asObject(teams.home)
  const away = asObject(teams.away)
  const visitors = asObject(teams.visitors)
  const fighters = asObject(record.fighters)
  const homeName = text(home.name) ?? text(fighters.home && asObject(fighters.home).name) ?? text(record.home)
  const awayName = text(away.name) ?? text(visitors.name) ?? text(fighters.away && asObject(fighters.away).name) ?? text(record.away)
  const sourceId = game.id ?? record.id
  const startsAt = eventDate(record)
  if (sourceId === undefined || sourceId === null || !homeName || !awayName || !startsAt) return null

  const startTime = new Date(startsAt)
  if (!Number.isFinite(startTime.getTime())) return null

  const status = asObject(game.status ?? record.status)
  const shortStatus = String(status.short ?? '').toUpperCase()
  const longStatus = String(status.long ?? status.name ?? '').toLowerCase()
  const isLive = LIVE_STATUSES.has(shortStatus) || /live|in progress|halftime|overtime|quarter [1-4]|period [1-3]/.test(longStatus)
  const isScheduled = ['NS', 'TBD', '1'].includes(shortStatus) || /not started|scheduled|upcoming|fixture/.test(longStatus)
  if (!isLive && (!isScheduled || startTime.getTime() <= Date.now())) return null

  const league = asObject(record.league)
  const competition = text(league.name) ?? text(record.competition) ?? label
  return {
    id: `${sport}:${String(sourceId)}`,
    sport,
    competition,
    home_team: homeName,
    away_team: awayName,
    starts_at: startTime.toISOString(),
    status: isLive ? 'live' : 'open',
    odds_home: null,
    odds_draw: null,
    odds_away: null,
  }
}

async function fetchProviderDay(host: string, endpoint: string, date: string) {
  const key = getApiFootballKey()
  if (!key) return null

  try {
    const response = await fetch(`https://${host}/${endpoint}?date=${date}`, {
      headers: { 'x-apisports-key': key },
  next: { revalidate: API_CACHE_SECONDS },
  signal: AbortSignal.timeout(8_000),
  })
    if (!response.ok) return null
    const data = (await response.json()) as { errors?: Record<string, unknown> | string[]; response?: unknown[] }
    if (data.errors && Object.keys(data.errors).length > 0) return null
    return Array.isArray(data.response) ? data.response : null
  } catch {
    return null
  }
}

async function saveSportEvents(sports: SportKey[], events: SportsEvent[]) {
  const admin = createAdminClient()
  const now = new Date().toISOString()
  const { error: deactivateError } = await admin
    .from('lagobet_events')
    .update({ is_active: false, updated_at: now })
    .in('sport', sports)
    .eq('is_demo', false)
    .not('provider_event_id', 'is', null)
  if (deactivateError) return null

  if (events.length === 0) return []

  const rows = events.map((event) => ({
    provider_event_id: event.id,
    sport: event.sport,
    competition: event.competition,
    home_team: event.home_team,
    away_team: event.away_team,
    starts_at: event.starts_at,
    status: event.status,
    odds_home: null,
    odds_draw: null,
    odds_away: null,
    is_active: false,
    is_demo: false,
    updated_at: now,
  }))
  const { data, error } = await admin
    .from('lagobet_events')
    .upsert(rows, { onConflict: 'provider_event_id' })
    .select('id, provider_event_id')
  if (error || !data) return null

  const ids = new Map(data.map((event) => [event.provider_event_id, event.id]))
  return events.flatMap((event) => {
    const id = ids.get(event.id)
    return id ? [{ ...event, id }] : []
  })
}

export async function getOtherSportsEvents(): Promise<{
  events: SportsEvent[]
  statuses: Record<SportKey, SportsFeedStatus>
}> {
  const statuses = Object.fromEntries(providers.map(({ sport }) => [sport, 'unavailable'])) as Record<SportKey, SportsFeedStatus>
  statuses.formula1 = 'limited'

  if (!getApiFootballKey()) {
    for (const { sport } of providers) statuses[sport] = 'missing_key'
    return { events: [], statuses }
  }

  const dates = Array.from({ length: DATE_WINDOW_DAYS }, (_, offset) => darEsSalaamDate(offset))
  const sportsToRefresh: SportKey[] = []
  const results = await Promise.all(providers.map(async ({ sport, label, host, endpoint }) => {
    const days: (unknown[] | null)[] = []
    for (const date of dates) days.push(await fetchProviderDay(host, endpoint, date))
    const successfulDays = days.filter((day): day is unknown[] => day !== null)
    if (successfulDays.length === 0) {
      statuses[sport] = 'unavailable'
      return []
    }

    sportsToRefresh.push(sport)
    const mapped = new Map<string, SportsEvent>()
    for (const record of successfulDays.flat()) {
      if (!isObject(record)) continue
      const event = mapProviderEvent(record, sport, label)
      if (event) mapped.set(event.id, event)
    }

    const sorted = [...mapped.values()].sort((left, right) => {
      if (left.status !== right.status) return left.status === 'live' ? -1 : 1
      return new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
    }).slice(0, MAX_EVENTS_PER_SPORT)

    statuses[sport] = sorted.length > 0 ? 'ready' : 'empty'
    return sorted
  }))

  if (sportsToRefresh.length === 0) return { events: [], statuses }

  const savedEvents = await saveSportEvents(sportsToRefresh, results.flat())
  if (!savedEvents) {
    for (const sport of sportsToRefresh) statuses[sport] = 'unavailable'
    return { events: [], statuses }
  }
  return { events: savedEvents, statuses }
}
