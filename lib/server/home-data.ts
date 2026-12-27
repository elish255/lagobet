import { Redis } from '@upstash/redis'
import { after } from 'next/server'
import type { HomeFeed } from '@/components/lagobet-app'
import { getFootballEvents as getApiFootballEvents } from '@/lib/server/apifootball-com'
import { footballMatchKey, getFootballEvents as getSportmonksEvents, getSportmonksLiveMatches, syncLiveMatchStates } from '@/lib/server/sportmonks'
import { getOddsApiEvents } from '@/lib/server/the-odds-api'
import { getPreMatchCorrectScoreEvents, getScheduledFootballEvents } from '@/lib/server/thestatsapi'
import { getSportApiFootballEvents } from '@/lib/server/sportapi'
import { getFootballDataEvents } from '@/lib/server/football-data'
import { syncFinishedFixtureScores } from '@/lib/server/fixture-scores'
import { buildEstimatedCorrectScoreMarkets } from '@/lib/server/odds-model'
import { computeAutoTags } from '@/lib/server/auto-tags'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { DEFAULT_SUPABASE_REQUEST_DEADLINE_MS } from '@/lib/supabase/deadline-fetch'
import { liveScoreOverrideFields } from '@/lib/live-scores'
import { isFullTimeCorrectScoreMarket, isListMarket, MAX_STANDARD_MARKET_ODDS } from '@/lib/markets'

const CORRECT_SCORE_NAME = /correct score|exact score|final score/i
const MATCH_TIME_TOLERANCE_MS = 30 * 60 * 1000

function withinOddsCap<T extends { odds: number }>(markets: T[]) {
  return markets.filter((market) => Number.isFinite(market.odds) && market.odds > 1 && market.odds <= MAX_STANDARD_MARKET_ODDS)
}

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

function isCorrectScoreMarket(market: { market_id: number; market_name: string }) {
  return CORRECT_SCORE_NAME.test(market.market_name)
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type EventSettingsRow = {
  id: string
  is_hot: boolean
  is_boosted: boolean
  disabled_market_ids: number[] | null
  score_override_home: number | null
  score_override_away: number | null
  minute_override: number | null
}

// PostgREST puts `.in()` ids in the URL, so hundreds of UUIDs in one request exceed the URL limit and the request fails.
const IDS_PER_QUERY = 150

async function selectEventsInChunks<Row>(admin: ReturnType<typeof createAdminClient>, columns: string, ids: string[]) {
  const chunks = Array.from({ length: Math.ceil(ids.length / IDS_PER_QUERY) }, (_, index) => ids.slice(index * IDS_PER_QUERY, (index + 1) * IDS_PER_QUERY))
  const results = await Promise.all(chunks.map((chunk) => admin.from('lagobet_events').select(columns).in('id', chunk)))
  const error = results.find((result) => result.error)?.error ?? null
  return { data: error ? null : results.flatMap((result) => (result.data ?? []) as Row[]), error }
}

type MatchWithMarkets = {
  id: string
  home_team: string
  away_team: string
  starts_at: string
  odds_markets: { market_id: number; market_name: string; outcome: string; odds: number }[]
}

function isSameFootballFixture(left: MatchWithMarkets, right: MatchWithMarkets) {
  const sameOrientation = sameTeamName(left.home_team, right.home_team)
    && sameTeamName(left.away_team, right.away_team)
  const reversedOrientation = sameTeamName(left.home_team, right.away_team)
    && sameTeamName(left.away_team, right.home_team)
  return (sameOrientation || reversedOrientation)
    && Math.abs(new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()) <= MATCH_TIME_TOLERANCE_MS
}

function attachSupplementalMarkets<T extends MatchWithMarkets & { status: 'open' | 'live' }>(events: T[], supplementalEvents: (MatchWithMarkets & { status: 'open' | 'live' })[], modelOddsEventIds: Set<string>) {
  return events.map((event) => {
    const kickoff = new Date(event.starts_at).getTime()
    const supplemental = supplementalEvents
      .map((candidate) => {
        const sameOrientation = sameTeamName(event.home_team, candidate.home_team)
          && sameTeamName(event.away_team, candidate.away_team)
        const reversedOrientation = sameTeamName(event.home_team, candidate.away_team)
          && sameTeamName(event.away_team, candidate.home_team)
        return { candidate, sameOrientation, reversedOrientation }
      })
      .filter(({ candidate, sameOrientation, reversedOrientation }) => {
        const sameFixture = sameOrientation || reversedOrientation
        return candidate.id !== event.id
          && sameFixture
          && Math.abs(new Date(candidate.starts_at).getTime() - kickoff) <= MATCH_TIME_TOLERANCE_MS
          && (candidate.odds_markets.some(isCorrectScoreMarket) || (event.status === 'live' && candidate.status === 'live'))
      })
      .sort((left, right) => Math.abs(new Date(left.candidate.starts_at).getTime() - kickoff) - Math.abs(new Date(right.candidate.starts_at).getTime() - kickoff))[0]
    if (!supplemental) return event

    const { candidate, reversedOrientation } = supplemental
    const replaceModelCorrectScore = modelOddsEventIds.has(event.id) && candidate.odds_markets.some(isCorrectScoreMarket)
    const ownMarkets = replaceModelCorrectScore ? event.odds_markets.filter((market) => !isCorrectScoreMarket(market)) : event.odds_markets
    const markets = new Map(ownMarkets.map((market) => [`${market.market_id}:${market.outcome}`, market]))
    for (const market of candidate.odds_markets) {
      const sameLiveFixture = event.status === 'live' && candidate.status === 'live' && !reversedOrientation
      if (!isCorrectScoreMarket(market) && !sameLiveFixture) continue
      let outcome = market.outcome
      if (reversedOrientation) {
        const score = outcome.match(/^(\d+)\s*[:\-–]\s*(\d+)$/)
        if (!score) continue
        outcome = `${score[2]}:${score[1]}`
      }
      const key = `${market.market_id}:${outcome}`
      if (!markets.has(key)) markets.set(key, { ...market, outcome })
    }
    return { ...event, odds_markets: [...markets.values()] }
  })
}

async function refreshPreMatchScoreMarkets(events: (MatchWithMarkets & { status: 'open' | 'live' })[], modelOddsEventIds: Set<string>) {
  const scoreEvents = await getPreMatchCorrectScoreEvents(events)
  if (scoreEvents.length === 0) return

  const enrichedEvents = attachSupplementalMarkets(events, scoreEvents, modelOddsEventIds).map((event) => ({
    ...event,
    odds_markets: event.odds_markets.map((market) =>
      market.market_id === 10 && CORRECT_SCORE_NAME.test(market.market_name) && isFullTimeCorrectScoreMarket(market)
        ? { ...market, market_name: 'Correct Score' }
        : market,
    ),
  }))
  const admin = createAdminClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS })
  const { data: storedEvents, error } = await selectEventsInChunks<{ id: string; odds_markets: unknown }>(
    admin,
    'id, odds_markets',
    enrichedEvents.map((event) => event.id).filter((id) => UUID_PATTERN.test(id)),
  )
  if (error || !storedEvents) return

  const storedById = new Map(storedEvents.map((event) => [event.id, event.odds_markets]))
  await Promise.all(enrichedEvents.flatMap((event) => {
    const currentMarkets = storedById.get(event.id)
    if (!Array.isArray(currentMarkets) || JSON.stringify(currentMarkets) === JSON.stringify(event.odds_markets)) return []
    return [admin.from('lagobet_events').update({ odds_markets: event.odds_markets }).eq('id', event.id)]
  }))
}

async function buildSharedFeed() {
  const [apiFootballFeed, oddsFeed, sportmonksLiveMatches, sportmonksFeed, statsApiFixtures, sportApiFeed, footballDataFeed] = await Promise.all([
    getApiFootballEvents(),
    getOddsApiEvents(),
    getSportmonksLiveMatches(),
    getSportmonksEvents(),
    getScheduledFootballEvents(),
    getSportApiFootballEvents(),
    getFootballDataEvents(),
  ])
  const oddsFootballEvents = oddsFeed.events.filter((event) => event.sport === 'football')
  const hasApiFootballOdds = apiFootballFeed.events.some((event) => event.odds_markets.length > 0)
  const supplementalFootballEvents = [...apiFootballFeed.events, ...sportmonksFeed.events, ...statsApiFixtures.events, ...sportApiFeed.events, ...footballDataFeed.events]
  const fallbackFootballFeed = hasApiFootballOdds ? apiFootballFeed : footballDataFeed.events.length > 0 ? footballDataFeed : sportmonksFeed
  const footballEventSources = [...oddsFootballEvents, ...apiFootballFeed.events, ...sportmonksFeed.events, ...statsApiFixtures.events, ...sportApiFeed.events, ...footballDataFeed.events]
  const modelOddsEventIds = new Set([...sportApiFeed.events, ...footballDataFeed.events].filter((event) => event.odds_markets.length > 0).map((event) => event.id))
  const oddsRank = (event: (typeof footballEventSources)[number]) =>
    event.odds_markets.length === 0 ? 0 : modelOddsEventIds.has(event.id) ? 1 : 2
  const mergedFootballEvents = footballEventSources.reduce<typeof footballEventSources>((merged, event) => {
    const existingIndex = merged.findIndex((candidate) => isSameFootballFixture(event, candidate))
    if (existingIndex === -1) {
      merged.push(event)
      return merged
    }

    const existing = merged[existingIndex]
    const eventRank = oddsRank(event)
    const existingRank = oddsRank(existing)
    if (eventRank > existingRank || (eventRank === existingRank && event.odds_markets.length > existing.odds_markets.length)) {
      merged[existingIndex] = event
    }
    return merged
  }, [])
  const hiddenModelEventIds = [...modelOddsEventIds].filter((id) => !mergedFootballEvents.some((event) => event.id === id))
  if (hiddenModelEventIds.length > 0) {
    after(async () => {
      const client = createAdminClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS })
      for (let index = 0; index < hiddenModelEventIds.length; index += IDS_PER_QUERY) {
        await client.from('lagobet_events').update({ is_active: false }).in('id', hiddenModelEventIds.slice(index, index + IDS_PER_QUERY))
      }
    })
  }
  const footballFeed = {
    events: mergedFootballEvents,
    status: mergedFootballEvents.length > 0 ? 'ready' as const : fallbackFootballFeed.status,
  }

  const footballEvents = footballFeed.events.map((event) => {
    if (event.status !== 'live') return event
    const liveState = sportmonksLiveMatches.get(footballMatchKey(event.home_team, event.away_team))
    if (!liveState) return event
    return {
      ...event,
      minute: event.minute ?? liveState.minute,
      home_score: liveState.home_score,
      away_score: liveState.away_score,
    }
  })
  after(() => syncLiveMatchStates(sportmonksLiveMatches))
  after(() => syncFinishedFixtureScores().catch((error) => {
    console.error('[home-data] Fixture score sync failed:', error)
  }))

  let feedEvents = [...oddsFeed.events.filter((event) => event.sport !== 'football'), ...footballEvents]
  const admin = createAdminClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS })

  if (footballEvents.length > 0 && supplementalFootballEvents.length > 0) {
    const { data: storedEvents, error: storedEventsError } = await selectEventsInChunks<{ id: string; odds_markets: unknown }>(
      admin,
      'id, odds_markets',
      footballEvents.map((event) => event.id).filter((id) => UUID_PATTERN.test(id)),
    )
    if (!storedEventsError && storedEvents) {
      const storedById = new Map(storedEvents.map((event) => [event.id, event.odds_markets]))
      const supplemented = attachSupplementalMarkets(footballEvents, supplementalFootballEvents, modelOddsEventIds)
      const eventsWithScoreEstimates = supplemented.map((event) => {
        const normalizedMarkets = event.odds_markets.map((market) =>
          market.market_id === 10 && CORRECT_SCORE_NAME.test(market.market_name) && isFullTimeCorrectScoreMarket(market)
            ? { ...market, market_name: 'Correct Score' }
            : market,
        )
        const eventWithNormalizedMarkets = { ...event, odds_markets: normalizedMarkets }
        const resultMarkets = normalizedMarkets.filter((market) => market.market_id === 1)
        const resultOdds = (side: 'home' | 'draw' | 'away', team: string) => {
          const aliases = side === 'home' ? ['home', '1'] : side === 'draw' ? ['draw', 'x', 'tie'] : ['away', '2']
          return resultMarkets.find((market) => {
            const outcome = market.outcome.trim().toLocaleLowerCase()
            return aliases.includes(outcome) || outcome === team.trim().toLocaleLowerCase()
          })?.odds ?? null
        }
        const estimatedMarkets = buildEstimatedCorrectScoreMarkets(
          event.odds_home ?? resultOdds('home', event.home_team),
          event.odds_draw ?? resultOdds('draw', ''),
          event.odds_away ?? resultOdds('away', event.away_team),
          'home_score' in event && typeof event.home_score === 'number' ? event.home_score : 0,
          'away_score' in event && typeof event.away_score === 'number' ? event.away_score : 0,
        )
        if (estimatedMarkets.length === 0) return eventWithNormalizedMarkets
        const retainedMarkets = normalizedMarkets.filter((market) => !isFullTimeCorrectScoreMarket(market))
        return { ...eventWithNormalizedMarkets, odds_markets: [...retainedMarkets, ...estimatedMarkets] }
      })
      const updates = eventsWithScoreEstimates.flatMap((event) => {
        const currentMarkets = storedById.get(event.id)
        const current = Array.isArray(currentMarkets) ? currentMarkets : []
        if (JSON.stringify(current) === JSON.stringify(event.odds_markets)) return []
        return [{ id: event.id, markets: event.odds_markets }]
      })
      const updateResults = await Promise.all(updates.map(async ({ id, markets }) => {
        const { error } = await admin.from('lagobet_events').update({ odds_markets: markets }).eq('id', id)
        return error ? null : [id, markets] as const
      }))
      const persistedMarkets = new Map(updateResults.flatMap((result) => result ? [result] : []))
      for (const event of eventsWithScoreEstimates) {
        const current = storedById.get(event.id)
        if (Array.isArray(current) && JSON.stringify(current) === JSON.stringify(event.odds_markets)) {
          persistedMarkets.set(event.id, event.odds_markets)
        }
      }
      feedEvents = feedEvents.map((event) => {
        const markets = persistedMarkets.get(event.id)
        return markets ? { ...event, odds_markets: markets } : event
      })
    }
  }

  if (footballEvents.length > 0) {
    after(() => refreshPreMatchScoreMarkets(footballEvents, modelOddsEventIds).catch((error) => {
      console.error('[home-data] Correct-score market refresh failed:', error)
    }))
  }

  return {
    events: feedEvents
      .map((event) => ({ ...event, odds_markets: withinOddsCap(event.odds_markets ?? []) }))
      .filter((event) => event.odds_markets.length > 0),
    feedStatuses: { ...oddsFeed.statuses, football: footballFeed.status },
  }
}

type FullFeed = Awaited<ReturnType<typeof buildSharedFeed>>
type FullEvent = FullFeed['events'][number]
type ListEvent = FullEvent & { market_count: number }
type SharedFeed = { events: ListEvent[]; feedStatuses: FullFeed['feedStatuses'] }

const EMPTY_SHARED_FEED: SharedFeed = {
  events: [],
  feedStatuses: {
    football: 'unavailable',
    afl: 'unavailable',
    baseball: 'unavailable',
    basketball: 'unavailable',
    cricket: 'unavailable',
    formula1: 'unavailable',
    golf: 'unavailable',
    handball: 'unavailable',
    hockey: 'unavailable',
    mma: 'unavailable',
    nba: 'unavailable',
    nfl: 'unavailable',
    rugby: 'unavailable',
    tennis: 'unavailable',
    volleyball: 'unavailable',
  },
}

export const EMPTY_HOME_FEED: HomeFeed = {
  ...EMPTY_SHARED_FEED,
  isAdmin: false,
  publishedSlip: null,
  publishedSlipResult: 'pending',
  publishedSlipCode: null,
}

const FEED_FRESH_MS = 60_000
const FEED_REFRESH_LOCK_MS = 3 * 60_000
const MEMORY_FRESH_MS = 20_000
const REDIS_FEED_KEY = 'lagobet:cache:public-match-feed:v2'
const REDIS_FEED_TTL_SECONDS = 6 * 60 * 60
const REDIS_REQUEST_TIMEOUT_MS = 600

type PublicMatchFeed = Pick<HomeFeed, 'events' | 'feedStatuses'>
type CachedPublicMatchFeed = { updatedAt: number; feed: PublicMatchFeed }

function createFeedRedis(signal?: AbortSignal) {
  const url = process.env.KV_REST_API_URL
  const token = process.env.KV_REST_API_TOKEN
  if (!url || !token) return null
  const timeout = AbortSignal.timeout(REDIS_REQUEST_TIMEOUT_MS)
  return new Redis({ url, token, signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
}

function isCachedPublicMatchFeed(value: unknown): value is CachedPublicMatchFeed {
  if (!value || typeof value !== 'object') return false
  const cached = value as Partial<CachedPublicMatchFeed>
  return Number.isFinite(cached.updatedAt)
    && !!cached.feed
    && Array.isArray(cached.feed.events)
    && typeof cached.feed.feedStatuses === 'object'
    && cached.feed.feedStatuses !== null
}

async function readCachedPublicMatchFeed(signal?: AbortSignal) {
  const redis = createFeedRedis(signal)
  if (!redis) return null
  try {
    const cached = await redis.get<unknown>(REDIS_FEED_KEY)
    return isCachedPublicMatchFeed(cached) ? cached : null
  } catch {
    return null
  }
}

async function writeCachedPublicMatchFeed(feed: PublicMatchFeed) {
  const redis = createFeedRedis()
  if (!redis) return
  await redis.set(REDIS_FEED_KEY, { updatedAt: Date.now(), feed }, { ex: REDIS_FEED_TTL_SECONDS })
}

// The full feed is several MB of JSON; the list only needs the markets shown in its columns.
function toListEvent(event: FullEvent): ListEvent {
  const allMarkets = withinOddsCap(event.odds_markets ?? [])
  return {
    ...event,
    odds_markets: allMarkets.filter((market) => isListMarket(market, event.home_team, event.away_team)),
    market_count: new Set(allMarkets.map((market) => market.market_id)).size,
  }
}

function toListFeed(feed: FullFeed): SharedFeed {
  return { events: feed.events.map(toListEvent), feedStatuses: feed.feedStatuses }
}

let memoryFeed: { at: number; feed: SharedFeed } | null = null

function getMemoryFeed() {
  return memoryFeed?.feed ?? null
}

type FeedCacheResult = { feed: SharedFeed | null; unavailable: boolean }

async function refreshFeedCache(): Promise<FeedCacheResult> {
  const admin = createAdminClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS })
  const startedAt = new Date()
  const lockCutoff = new Date(startedAt.getTime() - FEED_REFRESH_LOCK_MS).toISOString()
  let lockClaimed = false

  try {
    const { data: claimed, error: claimError } = await admin
      .from('lagobet_feed_cache')
      .update({ refreshing_at: startedAt.toISOString() })
      .eq('id', 1)
      .or(`refreshing_at.is.null,refreshing_at.lt."${lockCutoff}"`)
      .select('id')
    if (claimError) return { feed: getMemoryFeed(), unavailable: true }
    if (!claimed?.length) return { feed: null, unavailable: false }
    lockClaimed = true

    const feed = await buildSharedFeed()
    const listFeed = toListFeed(feed)
    if (listFeed.events.length > 0) memoryFeed = { at: Date.now(), feed: listFeed }
    const { error: cacheError } = await admin
      .from('lagobet_feed_cache')
      .update(feed.events.length > 0
        ? { events: feed.events, list_events: listFeed.events, feed_statuses: feed.feedStatuses, updated_at: new Date().toISOString(), refreshing_at: null }
        : { refreshing_at: null })
      .eq('id', 1)
    if (cacheError) throw cacheError
    lockClaimed = false
    return { feed: listFeed, unavailable: false }
  } catch {
    if (lockClaimed) {
      void Promise.resolve(admin.from('lagobet_feed_cache').update({ refreshing_at: null }).eq('id', 1)).catch(() => undefined)
    }
    return { feed: getMemoryFeed(), unavailable: true }
  }
}

function withoutStartedFixtures(feed: SharedFeed): SharedFeed {
  const now = Date.now()
  return { ...feed, events: feed.events.filter((event) => event.status === 'live' || new Date(event.starts_at).getTime() > now) }
}

async function appendAdminFixtures(feed: SharedFeed, signal?: AbortSignal): Promise<SharedFeed> {
  const admin = createAdminClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS, signal })

  try {
    const { data, error } = await admin
      .from('lagobet_events')
      .select('id, sport, competition, home_team, away_team, starts_at, status, odds_home, odds_draw, odds_away, is_hot, is_boosted, minute, home_score, away_score, odds_markets, disabled_market_ids')
      .like('provider_event_id', 'admin:%')
      .eq('is_active', true)
      .eq('is_demo', false)
      .in('status', ['open', 'live'])
      .order('starts_at', { ascending: true })
      .limit(100)
    if (error || !data?.length) return feed

    const adminEvents: ListEvent[] = data.flatMap((event) => {
      const kickoff = new Date(event.starts_at).getTime()
      if (event.status !== 'live' && kickoff <= Date.now()) return []
      const markets = withinOddsCap(Array.isArray(event.odds_markets) ? event.odds_markets : [])
      return [{
        ...event,
        odds_markets: markets.filter((market) => isListMarket(market, event.home_team, event.away_team)),
        market_count: new Set(markets.map((market) => market.market_id)).size,
        disabled_market_ids: Array.isArray(event.disabled_market_ids) ? event.disabled_market_ids : [],
      } as ListEvent]
    })
    const events = [...feed.events]
    for (const event of adminEvents) {
      const duplicate = events.some((existing) => existing.id === event.id || isSameFootballFixture(existing, event))
      if (!duplicate) events.push(event)
    }
    return { ...feed, events }
  } catch {
    return feed
  }
}

async function readCachedListFeed(signal?: AbortSignal): Promise<FeedCacheResult> {
  const admin = createAdminClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS, signal })

  try {
    const { data: cached, error } = await admin
      .from('lagobet_feed_cache')
      .select('list_events, feed_statuses, updated_at')
      .eq('id', 1)
      .maybeSingle()
    if (error) {
      // Log only the database error code, never URLs, keys or raw upstream text.
      console.warn('[home-data] Feed cache read failed', { code: error.code || 'request_failed' })
      return { feed: getMemoryFeed(), unavailable: true }
    }
    if (!cached) return { feed: null, unavailable: false }

    let events = (Array.isArray(cached.list_events) ? cached.list_events : []) as ListEvent[]
    events = events.map((event) => ({ ...event, odds_markets: withinOddsCap(event.odds_markets ?? []) }))
      .filter((event) => event.odds_markets.length > 0)
    if (events.length === 0) {
      const { data: full, error: fullError } = await admin.from('lagobet_feed_cache').select('events').eq('id', 1).maybeSingle()
      if (fullError) return { feed: getMemoryFeed(), unavailable: true }
      events = ((Array.isArray(full?.events) ? full.events : []) as FullEvent[]).map(toListEvent)
      if (events.length > 0) {
        after(async () => {
          await admin.from('lagobet_feed_cache').update({ list_events: events }).eq('id', 1)
        })
      }
    }
    if (events.length === 0) return { feed: null, unavailable: false }
    if (Date.now() - new Date(cached.updated_at).getTime() > FEED_FRESH_MS) {
      after(async () => {
        await refreshFeedCache()
      })
    }
    const feed = { events, feedStatuses: (cached.feed_statuses ?? {}) as SharedFeed['feedStatuses'] }
    memoryFeed = { at: Date.now(), feed }
    return { feed, unavailable: false }
  } catch {
    return { feed: getMemoryFeed(), unavailable: true }
  }
}

async function loadSharedFeed(signal?: AbortSignal): Promise<SharedFeed> {
  let feed: SharedFeed
  if (memoryFeed) {
    if (Date.now() - memoryFeed.at > MEMORY_FRESH_MS) {
      after(async () => {
        await readCachedListFeed()
      })
    }
    feed = withoutStartedFixtures(memoryFeed.feed)
  } else {
    const cached = await readCachedListFeed(signal)
    if (cached.feed) {
      feed = withoutStartedFixtures(cached.feed)
    } else if (cached.unavailable) {
      return EMPTY_SHARED_FEED
    } else {
      // A cold cache must not make a visitor wait for every provider.
      // Preserve the distributed refresh lock, but rebuild after responding.
      after(async () => {
        await refreshFeedCache()
      })
      feed = withoutStartedFixtures(getMemoryFeed() ?? EMPTY_SHARED_FEED)
    }
  }
  return appendAdminFixtures(feed, signal)
}

export async function loadFeedLiveEvents() {
  const { events } = await loadSharedFeed()
  return events
    .filter((event) => event.status === 'live')
    .map((event) => ({
      id: event.id,
      home_team: event.home_team,
      away_team: event.away_team,
      competition: event.competition,
      home_score: 'home_score' in event ? event.home_score ?? null : null,
      away_score: 'away_score' in event ? event.away_score ?? null : null,
      minute: 'minute' in event ? event.minute ?? null : null,
    }))
}

export async function loadMatchFeed(
  userId: string | null | Promise<string | null>,
  signal?: AbortSignal,
  options: { includePublishedSlip?: boolean } = {},
): Promise<HomeFeed> {
  const [sharedFeed, resolvedUserId] = await Promise.all([loadSharedFeed(signal), userId])
  const { events: feedEvents, feedStatuses } = sharedFeed
  const storedEventIds = feedEvents.map((event) => event.id).filter((id) => UUID_PATTERN.test(id))
  const admin = createAdminClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS, signal })
  const publishedSlipQuery = options.includePublishedSlip === false
    ? Promise.resolve({ data: null })
    : admin
        .from('lagobet_admin_slips')
        .select('selections, result, booking_code')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

  const [
    { data: marketSettings, error: marketSettingsError },
    { data: adminMembership },
    { data: publishedSlipRow },
  ] = await Promise.all([
    selectEventsInChunks<EventSettingsRow>(admin, 'id, is_hot, is_boosted, disabled_market_ids, score_override_home, score_override_away, minute_override', storedEventIds),
    resolvedUserId
      ? admin.from('lagobet_admins').select('user_id').eq('user_id', resolvedUserId).maybeSingle()
      : Promise.resolve({ data: null }),
    publishedSlipQuery,
  ])
  const settingsByEvent = new Map((marketSettings ?? []).map((row) => [row.id, row]))
  const autoTags = computeAutoTags(feedEvents)
  const events = feedEvents.map((event) => {
    const settings = settingsByEvent.get(event.id)
    const listMarkets = event.odds_markets ?? []
    // The match page fetches every other market from /api/events/markets.
    return {
      ...event,
      is_hot: settings?.is_hot === true || autoTags.hot.has(event.id),
      is_boosted: settings?.is_boosted === true || autoTags.boosted.has(event.id),
      ...(event.status === 'live' ? liveScoreOverrideFields(settings) : {}),
      odds_markets: listMarkets,
      market_count: event.market_count ?? new Set(listMarkets.map((market) => market.market_id)).size,
      disabled_market_ids: marketSettingsError
        ? listMarkets.map((market) => market.market_id)
        : settings?.disabled_market_ids ?? [],
    }
  })

  return {
    events,
    feedStatuses,
    isAdmin: Boolean(adminMembership),
    publishedSlip: (publishedSlipRow?.selections ?? null) as { event_id: string; market_id: number; outcome: string }[] | null,
    publishedSlipResult: (publishedSlipRow?.result ?? 'pending') as 'pending' | 'won' | 'lost',
    publishedSlipCode: (publishedSlipRow?.booking_code ?? null) as string | null,
  }
}

async function refreshPublicMatchFeedCache() {
  const refreshed = await refreshFeedCache()
  if (!refreshed.feed?.events.length) return
  const feed = await loadMatchFeed(null, undefined, { includePublishedSlip: false })
  if (feed.events.length > 0) {
    await writeCachedPublicMatchFeed({ events: feed.events, feedStatuses: feed.feedStatuses })
  }
}

export async function loadPublicMatchFeed(signal?: AbortSignal): Promise<PublicMatchFeed> {
  const cached = await readCachedPublicMatchFeed(signal)
  if (cached?.feed.events.length) {
    if (Date.now() - cached.updatedAt > FEED_FRESH_MS) {
      after(async () => {
        await refreshPublicMatchFeedCache().catch(() => undefined)
      })
    }
    const now = Date.now()
    return {
      ...cached.feed,
      events: cached.feed.events
        .map((event) => ({ ...event, odds_markets: withinOddsCap(event.odds_markets ?? []) }))
        .filter((event) => event.odds_markets.length > 0 && (event.status === 'live' || new Date(event.starts_at).getTime() > now)),
    }
  }

  const feed = await loadMatchFeed(null, signal, { includePublishedSlip: false })
  const publicFeed = { events: feed.events, feedStatuses: feed.feedStatuses }
  if (publicFeed.events.length > 0) {
    after(async () => {
      await writeCachedPublicMatchFeed(publicFeed).catch(() => undefined)
    })
  }
  return publicFeed
}

export async function loadWalletBalance(userId: string | null, signal?: AbortSignal): Promise<number | null> {
  if (!userId) return null
  const supabase = await createClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS, signal })
  const { data: wallet } = await supabase.from('lagobet_wallets').select('balance_tzs').eq('user_id', userId).maybeSingle()
  return wallet ? Number(wallet.balance_tzs) : null
}
