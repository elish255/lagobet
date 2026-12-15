import { createAdminClient } from '@/lib/supabase/admin'

export type SportKey = 'football' | 'afl' | 'baseball' | 'basketball' | 'cricket' | 'formula1' | 'golf' | 'handball' | 'hockey' | 'mma' | 'nba' | 'nfl' | 'rugby' | 'tennis' | 'volleyball'
export type FeedStatus = 'ready' | 'missing_key' | 'unavailable' | 'empty' | 'limited'
export type OddsMarket = { market_id: number; market_name: string; outcome: string; odds: number }
export type SportsEvent = {
  id: string
  sport: SportKey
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
  odds_markets: OddsMarket[]
}

type ApiSport = { key: string; active: boolean; title: string; group: string }
type ApiOutcome = { name: string; price: number; point?: number }
type ApiBookmaker = { title: string; markets?: Array<{ key: string; outcomes?: ApiOutcome[] }> }
type ApiEvent = { id: string; commence_time: string; home_team: string; away_team: string; bookmakers?: ApiBookmaker[] }
type ApiScoreEvent = { id: string; home_team: string; away_team: string; completed?: boolean; scores?: Array<{ name: string; score: string }> | null }
type LiveScore = { home: number; away: number }
type SportBucket = Exclude<SportKey, 'formula1'>
type StoredOddsApiEvent = { id: string; provider_event_id: string; competition: string | null }

const API_ROOT = 'https://api.the-odds-api.com/v4'
const ODDS_CACHE_SECONDS = 60 * 60
const SCORES_CACHE_SECONDS = 10 * 60
const SPORTS_CACHE_SECONDS = 12 * 60 * 60
const MAX_EVENTS_PER_SPORT = 60
const KEY_EXHAUSTED_COOLDOWN_MS = 6 * 60 * 60 * 1000
// Each odds request costs (markets x regions) credits, so football loads only the listed leagues and other sports load one league with h2h only.
const FOOTBALL_LEAGUES = [
  'soccer_epl',
  'soccer_uefa_champs_league',
  'soccer_spain_la_liga',
  'soccer_italy_serie_a',
  'soccer_germany_bundesliga',
  'soccer_france_ligue_one',
  'soccer_uefa_europa_league',
  'soccer_efl_champ',
]
const FOOTBALL_MARKETS = 'h2h,totals'
const OTHER_SPORT_MARKETS = 'h2h'
const exhaustedKeys = new Map<string, number>()
const sportBuckets: Array<{ sport: SportBucket; matches: (key: string, group: string) => boolean; preferred?: string[] }> = [
  {
    sport: 'football',
    matches: (key) => FOOTBALL_LEAGUES.includes(key),
    preferred: FOOTBALL_LEAGUES,
  },
  { sport: 'afl', matches: (key) => key.startsWith('aussierules_') },
  { sport: 'baseball', matches: (key) => key.startsWith('baseball_'), preferred: ['baseball_mlb'] },
  { sport: 'nba', matches: (key) => key === 'basketball_nba' },
  { sport: 'basketball', matches: (key) => key.startsWith('basketball_') && key !== 'basketball_nba' },
  { sport: 'cricket', matches: (key) => key.startsWith('cricket_') },
  { sport: 'golf', matches: (key, group) => key.startsWith('golf_') || group.toLowerCase().includes('golf') },
  { sport: 'handball', matches: (key) => key.startsWith('handball_') },
  { sport: 'hockey', matches: (key) => key.startsWith('icehockey_'), preferred: ['icehockey_nhl'] },
  { sport: 'mma', matches: (key) => key.startsWith('mma_') },
  { sport: 'nfl', matches: (key) => key.startsWith('americanfootball_'), preferred: ['americanfootball_nfl'] },
  { sport: 'rugby', matches: (key) => key.startsWith('rugbyleague_') || key.startsWith('rugbyunion_') },
  { sport: 'tennis', matches: (key) => key.startsWith('tennis_') },
  { sport: 'volleyball', matches: (key) => key.startsWith('volleyball_') },
]

function oddsApiKeys() {
  return (process.env.ODDS_API_KEY ?? '').split(/[\s,;]+/).filter(Boolean)
}

// ODDS_API_KEY may hold several comma-separated keys; a key that runs out of credits is skipped until the cooldown passes.
async function request<T>(url: URL, revalidateSeconds = ODDS_CACHE_SECONDS): Promise<T | null> {
  const now = Date.now()
  const keys = oddsApiKeys().filter((key) => (exhaustedKeys.get(key) ?? 0) <= now)
  for (const key of keys) {
    const keyedUrl = new URL(url)
    keyedUrl.searchParams.set('apiKey', key)
    try {
      const response = await fetch(keyedUrl, { next: { revalidate: revalidateSeconds }, signal: AbortSignal.timeout(8_000) })
      if (response.status === 401 || response.status === 429) {
        exhaustedKeys.set(key, Date.now() + KEY_EXHAUSTED_COOLDOWN_MS)
        continue
      }
      if (!response.ok) return null
      if (response.headers.get('x-requests-remaining') === '0') {
        exhaustedKeys.set(key, Date.now() + KEY_EXHAUSTED_COOLDOWN_MS)
      }
      return (await response.json()) as T
    } catch {
      return null
    }
  }
  return null
}

function marketId(key: string) {
  if (key === 'h2h') return 1
  if (key === 'spreads') return 9001
  if (key === 'totals') return 9002
  let hash = 0
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return (hash % 8000) + 1000
}

function mapEvent(event: ApiEvent, sport: SportBucket, competition: string): SportsEvent | null {
  if (!event.id || !event.commence_time || !event.home_team || !event.away_team) return null
  const kickoff = new Date(event.commence_time)
  if (!Number.isFinite(kickoff.getTime())) return null

  const marketNames: Record<string, string> = {
    h2h: 'Mshindi wa mechi',
    h2h_3_way: 'Mshindi wa mechi (3-way)',
    spreads: 'Handicap',
    alternate_spreads: 'Handicap (mistari mbadala)',
    totals: 'Over/Under',
    alternate_totals: 'Over/Under (mistari mbadala)',
  }
  const mappedMarkets = new Map<string, OddsMarket>()
  for (const bookmaker of event.bookmakers ?? []) {
    for (const market of bookmaker.markets ?? []) {
      const marketName = marketNames[market.key]
      if (!marketName) continue
      for (const outcome of market.outcomes ?? []) {
        const odds = Number(outcome.price)
        if (!outcome.name || !Number.isFinite(odds) || odds <= 1 || odds > 1000) continue
        const point = Number(outcome.point)
        const hasPoint = outcome.point !== undefined && Number.isFinite(point)
        const pointLabel = hasPoint ? `${point > 0 ? '+' : ''}${point}` : ''
        const formattedOutcome = hasPoint
          ? market.key === 'spreads' ? `${outcome.name} (${pointLabel})` : `${outcome.name} ${pointLabel}`
          : outcome.name
        const mapped = { market_id: marketId(market.key), market_name: marketName, outcome: formattedOutcome, odds }
        const key = `${mapped.market_id}:${mapped.outcome}`
        if (!mappedMarkets.has(key) || mappedMarkets.get(key)!.odds < odds) mappedMarkets.set(key, mapped)
      }
    }
  }
  const oddsMarkets = [...mappedMarkets.values()]
  const homeOdds = oddsMarkets.find((item) => item.outcome.toLowerCase() === event.home_team.toLowerCase())?.odds ?? null
  const awayOdds = oddsMarkets.find((item) => item.outcome.toLowerCase() === event.away_team.toLowerCase())?.odds ?? null
  const drawOdds = oddsMarkets.find((item) => /^(draw|tie|x)$/i.test(item.outcome))?.odds ?? null
  const isLive = kickoff.getTime() <= Date.now()

  return {
    id: `oddsapi:${event.id}`,
    sport,
    competition,
    home_team: event.home_team,
    away_team: event.away_team,
    starts_at: kickoff.toISOString(),
    status: isLive ? 'live' : 'open',
    odds_home: homeOdds,
    odds_draw: drawOdds,
    odds_away: awayOdds,
    odds_markets: oddsMarkets,
  }
}

// Omitting daysFrom returns live and upcoming games only, which costs 1 credit instead of 2.
async function fetchLiveScores(apiSportKey: string) {
  const url = new URL(`${API_ROOT}/sports/${encodeURIComponent(apiSportKey)}/scores`)
  const response = await request<ApiScoreEvent[]>(url, SCORES_CACHE_SECONDS)
  const scores = new Map<string, LiveScore>()
  for (const event of response ?? []) {
    const home = event.scores?.find((score) => score.name === event.home_team)
    const away = event.scores?.find((score) => score.name === event.away_team)
    const homeScore = Number(home?.score ?? NaN)
    const awayScore = Number(away?.score ?? NaN)
    if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) continue
    scores.set(`oddsapi:${event.id}`, { home: homeScore, away: awayScore })
  }
  return scores
}

function normalizeLeagueName(value: string) {
  return value.normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function parseFinalScore(event: ApiScoreEvent) {
  if (!event.completed || !Array.isArray(event.scores)) return null
  const home = event.scores.find((score) => score.name === event.home_team)?.score
  const away = event.scores.find((score) => score.name === event.away_team)?.score
  if (!/^\\d{1,3}$/.test(home ?? '') || !/^\\d{1,3}$/.test(away ?? '')) return null
  return `${home}-${away}`
}

export async function fetchOddsApiFinalScores(events: StoredOddsApiEvent[]) {
  if (!process.env.ODDS_API_KEY || events.length === 0) return []

  const sportsUrl = new URL(`${API_ROOT}/sports`)
  sportsUrl.searchParams.set('all', 'true')
  const sports = await request<ApiSport[]>(sportsUrl, SPORTS_CACHE_SECONDS)
  if (!sports) return []

  const eventsBySport = new Map<string, Array<{ id: string; eventId: string }>>()
  for (const event of events) {
    const eventId = event.provider_event_id.slice('oddsapi:'.length)
    if (!/^[a-f0-9]{32}$/i.test(eventId) || !event.competition) continue

    const competition = normalizeLeagueName(event.competition)
    const exactMatches = sports.filter((sport) => normalizeLeagueName(sport.title) === competition)
    const groupMatches = exactMatches.length === 0
      ? sports.filter((sport) => normalizeLeagueName(sport.group) === competition)
      : []
    const league = exactMatches.length === 1 ? exactMatches[0] : groupMatches.length === 1 ? groupMatches[0] : null
    if (!league) continue

    const groupedEvents = eventsBySport.get(league.key) ?? []
    groupedEvents.push({ id: eventId, eventId: event.id })
    eventsBySport.set(league.key, groupedEvents)
  }

  const finalScores: Array<{ eventId: string; score: string }> = []
  for (const [sportKey, groupedEvents] of eventsBySport) {
    for (let index = 0; index < groupedEvents.length; index += 20) {
      const chunk = groupedEvents.slice(index, index + 20)
      const url = new URL(`${API_ROOT}/sports/${encodeURIComponent(sportKey)}/scores`)
      url.searchParams.set('daysFrom', '3')
      url.searchParams.set('eventIds', chunk.map((event) => event.id).join(','))
      const response = await request<ApiScoreEvent[]>(url, SCORES_CACHE_SECONDS)
      for (const event of response ?? []) {
        const score = parseFinalScore(event)
        const matched = chunk.find((candidate) => candidate.id === event.id)
        if (matched && score) finalScores.push({ eventId: matched.eventId, score })
      }
    }
  }

  return finalScores
}

function withLiveScore(event: SportsEvent, scores: Map<string, LiveScore>): SportsEvent {
  const score = scores.get(event.id)
  return score ? { ...event, home_score: score.home, away_score: score.away } : event
}

const MAX_LIVE_AGE_MS = 4 * 60 * 60 * 1000

// The place-bet RPC rejects live events without a score, so the feed would otherwise list matches nobody can bet on.
function isBettableEvent(event: SportsEvent) {
  if (event.status === 'open') return new Date(event.starts_at).getTime() > Date.now()
  const hasScore = event.home_score != null && event.away_score != null
  return hasScore && Date.now() - new Date(event.starts_at).getTime() < MAX_LIVE_AGE_MS
}

async function saveEvents(sports: SportBucket[], events: SportsEvent[]) {
  const admin = createAdminClient()
  const now = new Date().toISOString()
  const recentLiveCutoff = new Date(Date.now() - MAX_LIVE_AGE_MS).toISOString()
  const { error: deactivateError } = await admin
    .from('lagobet_events')
    .update({ is_active: false, updated_at: now })
    .in('sport', sports)
    .eq('is_demo', false)
    .like('provider_event_id', 'oddsapi:%')
    .or(`status.neq.live,starts_at.lt.${recentLiveCutoff}`)
  if (deactivateError) return null
  if (events.length === 0) return []

  const { data: existingEvents, error: existingEventsError } = await admin
    .from('lagobet_events')
    .select('provider_event_id, odds_markets')
    .in('provider_event_id', events.map((event) => event.id))
  if (existingEventsError) return null
  const correctScoreMarkets = new Map((existingEvents ?? []).map((event) => [
    event.provider_event_id,
    (Array.isArray(event.odds_markets) ? event.odds_markets : []).filter((market: OddsMarket) =>
      [10, 31].includes(Number(market.market_id)) || /correct score|exact score/i.test(market.market_name)),
  ] as const))

  const rows = events.map((event) => {
    const mergedMarkets = new Map(event.odds_markets.map((market) => [`${market.market_id}:${market.outcome}`, market]))
    for (const market of correctScoreMarkets.get(event.id) ?? []) {
      mergedMarkets.set(`${market.market_id}:${market.outcome}`, market)
    }
    const oddsMarkets = [...mergedMarkets.values()]
    return {
      provider_event_id: event.id,
      sport: event.sport,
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
      odds_markets: oddsMarkets,
      is_active: (event.status === 'open' || event.status === 'live') && oddsMarkets.length > 0,
      is_demo: false,
      updated_at: now,
    }
  })
  const { data, error } = await admin.from('lagobet_events').upsert(rows, { onConflict: 'provider_event_id' }).select('id, provider_event_id')
  if (error || !data) return null
  const ids = new Map(data.map((event) => [event.provider_event_id, event.id]))
  return events.flatMap((event) => {
    const id = ids.get(event.id)
    return id ? [{ ...event, id }] : []
  })
}

export async function getOddsApiEvents(options: { excludeSports?: SportKey[] } = {}): Promise<{ events: SportsEvent[]; statuses: Record<SportKey, FeedStatus> }> {
  const statuses = Object.fromEntries(sportBuckets.map(({ sport }) => [sport, 'unavailable'])) as Record<SportKey, FeedStatus>
  statuses.formula1 = 'limited'
  if (!process.env.ODDS_API_KEY) {
    for (const { sport } of sportBuckets) statuses[sport] = 'missing_key'
    return { events: [], statuses }
  }

  const sportsUrl = new URL(`${API_ROOT}/sports`)
  const apiSports = await request<ApiSport[]>(sportsUrl, SPORTS_CACHE_SECONDS)
  if (!apiSports) return { events: [], statuses }

  const activeSports = apiSports.filter((sport) => sport.active)
  const excludedSports = new Set(options.excludeSports ?? [])
  const selected = sportBuckets.flatMap(({ sport, matches, preferred = [] }) => {
    if (excludedSports.has(sport)) return []
    const candidates = activeSports.filter((item) => matches(item.key, item.group))
    const preferredMatches = preferred.flatMap((key) => candidates.filter((item) => item.key === key))
    const prioritizedMatches = [
      ...preferredMatches,
      ...candidates.filter((item) => !preferredMatches.some((preferred) => preferred.key === item.key)),
    ]
    const matchesToLoad = sport === 'football' ? prioritizedMatches : prioritizedMatches.slice(0, 1)
    return matchesToLoad.map((apiSport) => ({ sport, apiSport }))
  })
  if (selected.length === 0) {
    for (const { sport } of sportBuckets) statuses[sport] = 'empty'
    return { events: [], statuses }
  }

  const results = await Promise.all(selected.map(async ({ sport, apiSport }) => {
    const oddsUrl = new URL(`${API_ROOT}/sports/${encodeURIComponent(apiSport.key)}/odds`)
    oddsUrl.searchParams.set('regions', 'eu')
    oddsUrl.searchParams.set('markets', sport === 'football' ? FOOTBALL_MARKETS : OTHER_SPORT_MARKETS)
    oddsUrl.searchParams.set('oddsFormat', 'decimal')
    oddsUrl.searchParams.set('dateFormat', 'iso')
    const response = await request<ApiEvent[]>(oddsUrl)
    if (!response) {
      return { sport, successful: false, events: [] as SportsEvent[] }
    }
    const events = response
      .flatMap((event) => {
        const mapped = mapEvent(event, sport, apiSport.title || apiSport.group)
        return mapped ? [mapped] : []
      })
      .sort((left, right) => new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime())
      .slice(0, MAX_EVENTS_PER_SPORT)
    const hasLiveEvent = events.some((event) => event.status === 'live')
    const liveScores = hasLiveEvent ? await fetchLiveScores(apiSport.key) : new Map<string, LiveScore>()
    return { sport, successful: true, events: events.map((event) => withLiveScore(event, liveScores)).filter(isBettableEvent) }
  }))

  const selectedSports = [...new Set(selected.map((result) => result.sport))]
  const successfulSports = [...new Set(results.filter((result) => result.successful).map((result) => result.sport))]
  for (const sport of selectedSports) {
    const sportResults = results.filter((result) => result.sport === sport)
    const hasSuccessfulFeed = sportResults.some((result) => result.successful)
    statuses[sport] = !hasSuccessfulFeed
      ? 'unavailable'
      : sportResults.some((result) => result.events.length > 0) ? 'ready' : 'empty'
  }
  if (successfulSports.length === 0) return { events: [], statuses }
  const eventsBySport = new Map<SportBucket, Map<string, SportsEvent>>()
  for (const result of results) {
    if (!result.successful) continue
    const events = eventsBySport.get(result.sport) ?? new Map<string, SportsEvent>()
    for (const event of result.events) events.set(event.id, event)
    eventsBySport.set(result.sport, events)
  }
  const eventsToSave = [...eventsBySport.values()].flatMap((events) => [...events.values()]
    .sort((left, right) => new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime())
    .slice(0, MAX_EVENTS_PER_SPORT))
  const saved = await saveEvents(successfulSports, eventsToSave)
  if (!saved) {
    for (const sport of successfulSports) statuses[sport] = 'unavailable'
    return { events: [], statuses }
  }
  return { events: saved, statuses }
}
