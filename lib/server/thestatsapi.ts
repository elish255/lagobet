import { createHash } from 'node:crypto'
import { unstable_cache } from 'next/cache'
import { MAX_CORRECT_SCORE_ODDS } from '@/lib/markets'
import { createAdminClient } from '@/lib/supabase/admin'

export type StatsApiMatchTarget = {
  id: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open' | 'live'
  odds_markets: { market_id: number; market_name: string; outcome: string; odds: number }[]
}

export type StatsApiCorrectScoreEvent = {
  id: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open'
  odds_markets: { market_id: number; market_name: string; outcome: string; odds: number }[]
}

type StatsApiTeam = { name?: string }
type StatsApiMatch = {
  id?: string
  competition_id?: string
  competition_name?: string
  utc_date?: string
  status?: string
  home_team?: StatsApiTeam
  away_team?: StatsApiTeam
  odds_available?: boolean
}
type StatsApiMatchesResponse = {
  data?: StatsApiMatch[]
  meta?: { total_pages?: number }
}
type StatsApiCompetition = { id?: string; name?: string }
type StatsApiCompetitionsResponse = { data?: StatsApiCompetition[] }
type StatsApiScheduledEvent = StatsApiMatchTarget & {
  sport: 'football'
  competition: string
  minute?: number | null
  odds_home: null
  odds_draw: null
  odds_away: null
}
type StatsApiOddsResponse = {
  data?: {
    bookmakers?: Array<{
      bookmaker?: string
      markets?: {
        correct_score?: Record<string, { opening?: string | number; last_seen?: string | number }>
      }
    }>
  }
}

const API_ROOT = 'https://api.thestatsapi.com/api/football'
const CACHE_SECONDS = 60
const CORRECT_SCORE_MARKET_ID = 10
const MATCH_TIME_TOLERANCE_MS = 30 * 60 * 1000
const ODDS_CONCURRENCY = 4

function normalizeTeamName(name: string) {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function sameTeamName(left: string, right: string) {
  const normalizedLeft = normalizeTeamName(left)
  const normalizedRight = normalizeTeamName(right)
  const shorter = normalizedLeft.length <= normalizedRight.length ? normalizedLeft : normalizedRight
  const longer = normalizedLeft.length <= normalizedRight.length ? normalizedRight : normalizedLeft
  return normalizedLeft === normalizedRight || (shorter.length >= 4 && (longer.startsWith(shorter) || longer.endsWith(shorter)))
}

function addUtcDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

async function fetchStatsApi<T>(path: string): Promise<T | null> {
  const token = process.env.STATSAPI_API_KEY
  if (!token) return null

  const tokenFingerprint = createHash('sha256').update(token).digest('hex')
  try {
    const getCachedResponse = unstable_cache(
      async () => {
        try {
          const response = await fetch(`${API_ROOT}${path}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
            signal: AbortSignal.timeout(8_000),
          })
          if (!response.ok) return null
          return (await response.json()) as T
        } catch {
          return null
        }
      },
      ['thestatsapi-football', tokenFingerprint, path],
      { revalidate: CACHE_SECONDS, tags: ['football-feed'] },
    )
    return await getCachedResponse()
  } catch {
    return null
  }
}

export async function getScheduledFootballEvents(): Promise<{ events: StatsApiScheduledEvent[]; status: 'ready' | 'missing_key' | 'unavailable' | 'empty' }> {
  if (!process.env.STATSAPI_API_KEY) return { events: [], status: 'missing_key' }

  const query = new URLSearchParams({ status: 'scheduled', sort: 'utc_date', per_page: '100', page: '1' })
  const matchesResponse = await fetchStatsApi<StatsApiMatchesResponse>(`/matches?${query.toString()}`)
  if (!matchesResponse || !Array.isArray(matchesResponse.data)) return { events: [], status: 'unavailable' }
  if (matchesResponse.data.length === 0) return { events: [], status: 'empty' }

  const needsCompetitionLookup = matchesResponse.data.some((match) => !match.competition_name?.trim())
  const competitionsResponse = needsCompetitionLookup
    ? await fetchStatsApi<StatsApiCompetitionsResponse>('/competitions?per_page=100&page=1')
    : null
  const competitions = new Map((competitionsResponse?.data ?? []).flatMap((competition) =>
    competition.id && competition.name ? [[competition.id, competition.name] as const] : [],
  ))
  const now = Date.now()
  const fixtures = matchesResponse.data.flatMap((match): StatsApiScheduledEvent[] => {
    const id = match.id?.trim()
    const home = match.home_team?.name?.trim()
    const away = match.away_team?.name?.trim()
    const kickoff = new Date(match.utc_date ?? '')
    if (!id || !/^mt_[a-z0-9_-]+$/i.test(id) || !home || !away || !Number.isFinite(kickoff.getTime()) || kickoff.getTime() <= now) return []
    return [{
      id: `thestatsapi:${id}`,
      sport: 'football',
      competition: match.competition_name?.trim() || competitions.get(match.competition_id ?? '') || 'Football',
      home_team: home,
      away_team: away,
      starts_at: kickoff.toISOString(),
      status: 'open',
      odds_home: null,
      odds_draw: null,
      odds_away: null,
      odds_markets: [],
    }]
  })
  if (fixtures.length === 0) return { events: [], status: 'empty' }

  try {
    const admin = createAdminClient()
    const nowIso = new Date(now).toISOString()
    const rows = fixtures.map((event) => ({
      provider_event_id: event.id,
      sport: 'football',
      competition: event.competition,
      home_team: event.home_team,
      away_team: event.away_team,
      starts_at: event.starts_at,
      status: event.status,
      minute: null,
      home_score: null,
      away_score: null,
      odds_home: null,
      odds_draw: null,
      odds_away: null,
      odds_markets: [],
      is_active: false,
      is_demo: false,
      updated_at: nowIso,
    }))
    const { data, error } = await admin
      .from('lagobet_events')
      .upsert(rows, { onConflict: 'provider_event_id' })
      .select('id, provider_event_id')
    if (error || !data) return { events: [], status: 'unavailable' }

    const ids = new Map(data.map((event) => [event.provider_event_id, event.id]))
    const savedFixtures = fixtures.flatMap((event) => {
      const id = ids.get(event.id)
      return id ? [{ ...event, id }] : []
    })
    return { events: savedFixtures, status: savedFixtures.length > 0 ? 'ready' : 'unavailable' }
  } catch {
    return { events: [], status: 'unavailable' }
  }
}

function scoreMarkets(match: StatsApiMatch, response: StatsApiOddsResponse | null): StatsApiCorrectScoreEvent | null {
  const bookmakers = response?.data?.bookmakers ?? []
  const orderedBookmakers = [...bookmakers].sort((left, right) => {
    const leftPreferred = left.bookmaker?.toLowerCase() === 'bet365' ? 0 : 1
    const rightPreferred = right.bookmaker?.toLowerCase() === 'bet365' ? 0 : 1
    return leftPreferred - rightPreferred
  })
  const correctScore = orderedBookmakers.find((bookmaker) => bookmaker.markets?.correct_score)?.markets?.correct_score
  if (!correctScore || !match.id || !match.home_team?.name || !match.away_team?.name || !match.utc_date) return null

  const odds_markets = Object.entries(correctScore).flatMap(([outcome, price]) => {
    const normalizedOutcome = outcome.replace(/\s/g, '').replace(/-/g, ':')
    if (!/^\d+:\d+$/.test(normalizedOutcome)) return []
    const odds = Number(price.last_seen ?? price.opening)
    if (!Number.isFinite(odds) || odds <= 1 || odds > MAX_CORRECT_SCORE_ODDS) return []
    return [{ market_id: CORRECT_SCORE_MARKET_ID, market_name: 'Correct Score', outcome: normalizedOutcome, odds }]
  })
  if (odds_markets.length === 0) return null

  return {
    id: `thestatsapi:${match.id}`,
    home_team: match.home_team.name,
    away_team: match.away_team.name,
    starts_at: new Date(match.utc_date).toISOString(),
    status: 'open',
    odds_markets,
  }
}

export async function getPreMatchCorrectScoreEvents(targets: StatsApiMatchTarget[]): Promise<StatsApiCorrectScoreEvent[]> {
  const now = Date.now()
  const openTargets = targets.filter((event) => {
    const kickoff = new Date(event.starts_at).getTime()
    return event.status === 'open'
      && kickoff >= now - 30 * 60 * 1000
      && !event.odds_markets.some((market) =>
        market.market_id === CORRECT_SCORE_MARKET_ID || /correct score|exact score|final score/i.test(market.market_name),
      )
  })
  if (openTargets.length === 0 || !process.env.STATSAPI_API_KEY) return []

  const targetTimes = openTargets.map((event) => new Date(event.starts_at)).filter((date) => Number.isFinite(date.getTime()))
  if (targetTimes.length === 0) return []
  const targetDates = [...new Set(targetTimes.map((date) => date.toISOString().slice(0, 10)))].sort()
  const lookupDates = [...new Set(targetDates.flatMap((date) => [
    addUtcDays(date, -1),
    date,
    addUtcDays(date, 1),
  ]))].sort()
  const matches: StatsApiMatch[] = []

  for (const date of lookupDates) {
    const query = new URLSearchParams({
      date_from: date,
      date_to: date,
      per_page: '100',
      page: '1',
      status: 'scheduled',
    })
    const response = await fetchStatsApi<StatsApiMatchesResponse>(`/matches?${query.toString()}`)
    if (!Array.isArray(response?.data)) continue
    matches.push(...response.data)

    const totalPages = Math.max(1, Number(response.meta?.total_pages ?? 1))
    for (let page = 2; page <= totalPages; page++) {
      query.set('page', String(page))
      const pageResponse = await fetchStatsApi<StatsApiMatchesResponse>(`/matches?${query.toString()}`)
      if (Array.isArray(pageResponse?.data)) matches.push(...pageResponse.data)
    }
  }

  const matchedFixtures = new Map<string, StatsApiMatch>()
  for (const target of openTargets) {
    const targetTime = new Date(target.starts_at).getTime()
    const fixture = matches
      .filter((match) => match.odds_available && match.id && match.utc_date && match.home_team?.name && match.away_team?.name)
      .map((match) => {
        const sameOrientation = sameTeamName(target.home_team, match.home_team!.name!)
          && sameTeamName(target.away_team, match.away_team!.name!)
        const reversedOrientation = sameTeamName(target.home_team, match.away_team!.name!)
          && sameTeamName(target.away_team, match.home_team!.name!)
        const difference = Math.abs(new Date(match.utc_date!).getTime() - targetTime)
        return { match, sameFixture: sameOrientation || reversedOrientation, difference }
      })
      .filter(({ sameFixture, difference }) => sameFixture && difference <= MATCH_TIME_TOLERANCE_MS)
      .sort((left, right) => left.difference - right.difference)[0]?.match
    if (fixture?.id) matchedFixtures.set(fixture.id, fixture)
  }

  const fixtures = [...matchedFixtures.values()]
    .sort((left, right) => new Date(left.utc_date!).getTime() - new Date(right.utc_date!).getTime())
  const events: StatsApiCorrectScoreEvent[] = []
  for (let index = 0; index < fixtures.length; index += ODDS_CONCURRENCY) {
    const batch = fixtures.slice(index, index + ODDS_CONCURRENCY)
    const results = await Promise.all(batch.map(async (match) => {
      const response = await fetchStatsApi<StatsApiOddsResponse>(`/matches/${encodeURIComponent(match.id!)}/odds`)
      return scoreMarkets(match, response)
    }))
    events.push(...results.filter((event): event is StatsApiCorrectScoreEvent => event !== null))
  }

  return events
}
