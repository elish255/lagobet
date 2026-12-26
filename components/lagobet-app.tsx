'use client'

import { FormEvent, Suspense, use, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useLanguage } from '@/components/language-provider'
import { REUSE_SLIP_EVENT, takePendingSlipReuse } from '@/lib/reuse-slip'
import { OPEN_MENU_EVENT } from '@/lib/menu-events'
import HomeTop, { type QuickLink } from '@/components/home/home-top'
import HotMatches, { type HotMatch } from '@/components/home/hot-matches'
import SideMenu from '@/components/home/side-menu'
import SiteFooter from '@/components/home/site-footer'
import SiteHeader from '@/components/home/site-header'
import TeamCrest from '@/components/home/team-crest'
import LiveMatchView from '@/components/home/live-match-view'
import LoadMore from '@/components/home/load-more'
import LivePreview, { type LivePreviewMatch } from '@/components/home/live-preview'
import MatchTags from '@/components/home/match-tags'
import { matchShortId } from '@/lib/match-id'
import { OddsValue, type OddsMovement } from '@/components/home/market-odds'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarDays, ChevronDown, ChevronRight, Lock, Search, ShieldCheck, Ticket, Trash2, X } from 'lucide-react'
import { isLockedLiveOutcome } from '@/lib/live-odds-lock'
import { LIST_MARKET_TABS, listColumnFor, matchesMarketCategory, type ListMarketTab, type OddsMarket } from '@/lib/markets'
import { applyLiveScoreOverrides } from '@/lib/live-scores'
import { useLiveScores } from '@/components/use-live-scores'
import useSWR from 'swr'
import { DEFAULT_BET_LIMITS, fetchPublicSettings, type PublicSettings } from '@/lib/settings'
import { isInsufficientBalanceMessage, showInsufficientBalance } from '@/lib/insufficient-balance'
import { BetPlacedDialog, BetResultWatcher, Toast, type PlacedTicket } from '@/components/bet-popups'
import HighBalanceWithdrawalDialog from '@/components/high-balance-withdrawal-dialog'

type SportKey = 'football' | 'afl' | 'baseball' | 'basketball' | 'cricket' | 'formula1' | 'golf' | 'handball' | 'hockey' | 'mma' | 'nba' | 'nfl' | 'rugby' | 'tennis' | 'volleyball'
type EventRow = {
  id: string
  sport: SportKey
  competition: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open' | 'live'
  is_hot?: boolean
  is_boosted?: boolean
  minute?: number | null
  home_score?: number | null
  away_score?: number | null
  odds_home: number | null
  odds_draw: number | null
  odds_away: number | null
  odds_markets?: OddsMarket[]
  market_count?: number
  disabled_market_ids?: number[]
}

const LIST_PAGE_SIZE = 30

type EventMarketsResponse = { markets: Record<string, OddsMarket[]> }

async function fetchEventMarkets(ids: string[]): Promise<EventMarketsResponse> {
  const response = await fetch(`/api/events/markets?ids=${ids.map(encodeURIComponent).join(',')}`)
  if (!response.ok) throw new Error('markets_unavailable')
  return response.json()
}
type Selection = { event: EventRow; market_id: number; market_name: string; outcome: string; odds: number }
type RejectedLegReason = 'started' | 'ended' | 'live_odds' | 'market' | 'locked'
const rejectedLegLabels: Record<RejectedLegReason, string> = {
  started: 'Mechi imeshaanza — iondoe kwenye mkeka',
  ended: 'Mechi haipatikani tena — iondoe kwenye mkeka',
  live_odds: 'Odds za live hazipatikani kwa sasa — iondoe kwenye mkeka',
  market: 'Chaguo hili halipatikani tena — iondoe kwenye mkeka',
  locked: 'Odds za timu inayoongoza zimefungwa — iondoe kwenye mkeka',
}

function selectionKey(selection: { event: { id: string }; market_id: number; outcome: string }) {
  return `${selection.event.id}:${selection.market_id}:${selection.outcome}`
}

function parseRejectedLegs(value: unknown): Record<string, RejectedLegReason> {
  if (!Array.isArray(value)) return {}
  const legs: Record<string, RejectedLegReason> = {}
  for (const item of value as { event_id?: unknown; market_id?: unknown; outcome?: unknown; reason?: unknown }[]) {
    if (typeof item?.event_id !== 'string' || typeof item.outcome !== 'string') continue
    const reason = typeof item.reason === 'string' && item.reason in rejectedLegLabels ? (item.reason as RejectedLegReason) : 'ended'
    legs[`${item.event_id}:${Number(item.market_id)}:${item.outcome}`] = reason
  }
  return legs
}
type FeedStatus = 'ready' | 'missing_key' | 'unavailable' | 'empty' | 'limited'
type SharedSelection = { event_id: string; market_id: number; outcome: string }
type PublishedSlipSnapshot = { id: string | null; selections: SharedSelection[] | null }

async function fetchPublishedSlip(): Promise<PublishedSlipSnapshot> {
  const response = await fetch('/api/slips/published', { cache: 'no-store' })
  if (!response.ok) throw new Error('published_slip_unavailable')
  return response.json()
}

export type HomeFeed = {
  events: EventRow[]
  feedStatuses: Record<SportKey, FeedStatus>
  isAdmin: boolean
  publishedSlip: SharedSelection[] | null
  publishedSlipResult: SlipResult
  publishedSlipCode: string | null
}
type PublicFeed = Pick<HomeFeed, 'events' | 'feedStatuses'>

async function fetchMatchFeed(): Promise<PublicFeed> {
  const response = await fetch('/api/events/feed', { cache: 'no-store', signal: AbortSignal.timeout(18_000) })
  if (!response.ok) throw new Error('feed_unavailable')
  return response.json()
}

type Props = {
  feed: Promise<HomeFeed>
  walletBalance: Promise<number | null>
  user: { id: string; phone: string } | null
}
type ContentProps = HomeFeed & {
  walletBalance: number | null
  user: { id: string; phone: string } | null
}

type SlipResult = 'pending' | 'won' | 'lost'

const slipResultLabels: Record<SlipResult, string> = {
  pending: 'Inasubiri matokeo',
  won: 'Mkeka umeshinda',
  lost: 'Mkeka umeshindwa',
}

const money = (value: number) => `TZS ${value.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
function outcomeShortLabel(event: EventRow, outcome: string) {
  const value = outcome.trim().toLowerCase()
  if (['1', 'home', 'sare-1', event.home_team.toLowerCase()].includes(value)) return '1'
  if (['x', 'draw', 'sare', 'tie'].includes(value)) return 'X'
  if (['2', 'away', event.away_team.toLowerCase()].includes(value)) return '2'
  return outcome
}

const outcomeRank = (label: string) => ({ '1': 0, X: 1, '2': 2 } as Record<string, number>)[label] ?? 3

type OddsSnapshot = Record<string, { odds: number; movement?: OddsMovement }>
const ODDS_SNAPSHOT_KEY = 'lagobet:odds-snapshot'
const oddsKey = (eventId: string, market: OddsMarket) => `${eventId}:${market.market_id}:${market.outcome}`

function readOddsSnapshot(): OddsSnapshot {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(ODDS_SNAPSHOT_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as OddsSnapshot) : {}
  } catch {
    return {}
  }
}

function useOddsMovement(events: EventRow[]) {
  const [movements, setMovements] = useState<Record<string, OddsMovement>>({})

  useEffect(() => {
    const previous = readOddsSnapshot()
    const snapshot: OddsSnapshot = {}
    const nextMovements: Record<string, OddsMovement> = {}
    for (const event of events) {
      for (const market of event.odds_markets ?? []) {
        if (!matchesMarketCategory('result', market)) continue
        const key = oddsKey(event.id, market)
        const before = previous[key]
        const movement: OddsMovement | undefined = before && typeof before.odds === 'number' && before.odds !== market.odds
          ? (market.odds > before.odds ? 'up' : 'down')
          : before?.movement
        snapshot[key] = movement ? { odds: market.odds, movement } : { odds: market.odds }
        if (movement) nextMovements[key] = movement
      }
    }
    try {
      window.localStorage.setItem(ODDS_SNAPSHOT_KEY, JSON.stringify(snapshot))
    } catch {
      // Storage can be full or disabled; arrows still work for this session.
    }
    setMovements(nextMovements)
  }, [events])

  return movements
}

type LiveMinuteSample = { minute: number | null | undefined; receivedAt: number }
type LiveClock = { minuteSamples: ReadonlyMap<string, LiveMinuteSample>; now: number }

function useLiveClock(events: EventRow[]) {
  const minuteSamples = useRef(new Map<string, LiveMinuteSample>())
  const [clock, setClock] = useState<LiveClock | null>(null)

  useEffect(() => {
    const updateClock = () => {
      const now = Date.now()
      const liveFootballEvents = events.filter((event) => event.status === 'live' && event.sport === 'football')
      const liveEventIds = new Set(liveFootballEvents.map((event) => event.id))

      for (const eventId of minuteSamples.current.keys()) {
        if (!liveEventIds.has(eventId)) minuteSamples.current.delete(eventId)
      }
      for (const event of liveFootballEvents) {
        const sample = minuteSamples.current.get(event.id)
        if (!sample || sample.minute !== event.minute) {
          minuteSamples.current.set(event.id, { minute: event.minute, receivedAt: now })
        }
      }

      setClock({ now, minuteSamples: new Map(minuteSamples.current) })
    }

    updateClock()
    const timer = window.setInterval(updateClock, 15_000)
    return () => window.clearInterval(timer)
  }, [events])

  return clock
}

function liveMinuteLabel(event: EventRow, clock: LiveClock | null) {
  if (event.minute == null) return 'LIVE'
  if (event.sport !== 'football' || !clock) return `${event.minute}'`

  const sample = clock.minuteSamples.get(event.id)
  const receivedAt = sample?.minute === event.minute ? sample.receivedAt : clock.now
  const elapsedSinceSample = Math.floor((clock.now - receivedAt) / 60_000)
  const minute = event.minute <= 45
    ? Math.min(45, event.minute + elapsedSinceSample)
    : event.minute + elapsedSinceSample
  if (minute < 1) return `${event.minute}'`
  return minute > 90 ? "90+'" : `${minute}'`
}

const marketTotal = (event: EventRow) => event.market_count ?? new Set((event.odds_markets ?? []).map((market) => market.market_id)).size

type SortMode = 'upcoming' | 'popular'
const MATCH_TABS: { key: SortMode | 'live'; label: string }[] = [
  { key: 'upcoming', label: 'Zijazo' },
  { key: 'popular', label: 'Maarufu' },
  { key: 'live', label: 'Live' },
]

const sportTabClass = (active: boolean) => `-mb-px shrink-0 border-b-2 py-2 text-sm font-bold transition ${active ? 'border-up text-up' : 'border-transparent text-muted-foreground hover:text-foreground'}`
const oddCellClass = (selected: boolean) => `flex h-10 min-w-0 flex-1 items-center justify-center font-mono text-[15px] font-bold tabular-nums transition disabled:cursor-not-allowed ${selected ? 'bg-odds-selected text-on-media' : 'bg-odds-cell text-odds-ink hover:brightness-95'}`
type TimeFilter = 'all' | 'today' | 'soon'
type BetMode = 'multiple' | 'single'
const SOON_WINDOW_MS = 3 * 60 * 60 * 1000

const sports: { key: SportKey; label: string }[] = [
  { key: 'football', label: 'Soka' },
  { key: 'afl', label: 'AFL' },
  { key: 'baseball', label: 'Baseball' },
  { key: 'basketball', label: 'Basketball' },
  { key: 'cricket', label: 'Cricket' },
  { key: 'formula1', label: 'Formula 1' },
  { key: 'golf', label: 'Golf' },
  { key: 'handball', label: 'Handball' },
  { key: 'hockey', label: 'Hockey' },
  { key: 'mma', label: 'MMA' },
  { key: 'nba', label: 'NBA' },
  { key: 'nfl', label: 'NFL' },
  { key: 'rugby', label: 'Rugby' },
  { key: 'tennis', label: 'Tennis' },
  { key: 'volleyball', label: 'Volleyball' },
]

const TIME_ZONE = 'Africa/Dar_es_Salaam'
const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TIME_ZONE })

function dayTag(iso: string, language: 'sw' | 'en') {
  const key = dayKey(iso)
  const today = dayKey(new Date().toISOString())
  const tomorrow = dayKey(new Date(Date.now() + 86_400_000).toISOString())
  const locale = language === 'en' ? 'en-GB' : 'sw-TZ'
  const dateLabel = new Date(iso).toLocaleDateString(locale, {
    timeZone: TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  if (key === today) return `${language === 'en' ? 'Today' : 'Leo'} · ${dateLabel}`
  if (key === tomorrow) return `${language === 'en' ? 'Tomorrow' : 'Kesho'} · ${dateLabel}`
  return dateLabel
}

const STAKE_PRESETS = [1000, 2000, 5000, 10000]
const DEFAULT_STAKE = STAKE_PRESETS[0]
const STAKE_MULTIPLIERS = [1, 2, 5, 10]
const presetLabel = (value: number) => value >= 1_000_000 ? `${value / 1_000_000}M` : value >= 1000 ? `${value / 1000}K` : String(value)
function stakePresetsFor(min: number, max: number) {
  const standard = STAKE_PRESETS.filter((value) => value >= min && value <= max)
  if (standard.length === STAKE_PRESETS.length) return standard
  return STAKE_MULTIPLIERS.map((multiplier) => min * multiplier).filter((value) => value <= max)
}
const percentLabel = (rate: number) => `${Math.round(rate * 100)}%`

type ActiveTab = 'all' | 'sports' | 'live'
const SLIP_TAB = 'betslip'

function parseActiveTab(value: string | null): ActiveTab {
  return value === 'live' || value === 'sports' ? value : 'all'
}

export default function LagobetApp(props: Props) {
  return (
    <Suspense fallback={<MatchFeedFallback />}>
      <LagobetAppWithFeed {...props} />
    </Suspense>
  )
}

function LagobetAppWithFeed({ feed, walletBalance, user }: Props) {
  const resolvedFeed = use(feed)
  const resolvedWalletBalance = use(walletBalance)
  return <LagobetAppContent {...resolvedFeed} user={user} walletBalance={resolvedWalletBalance} />
}

export function MatchFeedFallback() {
  return (
    <div className="min-h-screen bg-background" aria-busy="true">
      <span className="sr-only" role="status">Mechi zinafunguka</span>
      <div className="h-13 bg-header" />
      <div className="flex gap-2 overflow-hidden bg-card p-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-17 w-[4.5rem] shrink-0 animate-pulse rounded-lg bg-odd" />)}
      </div>
      <div className="mt-2 flex flex-col bg-card" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 border-b border-border px-3 py-3">
            <div className="flex flex-1 flex-col gap-2">
              <div className="h-3 w-2/5 animate-pulse rounded-full bg-odd" />
              <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-odd" />
              <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-odd" />
            </div>
            <div className="flex w-44 gap-1">
              <div className="h-12 flex-1 animate-pulse rounded bg-odd" />
              <div className="h-12 flex-1 animate-pulse rounded bg-odd" />
              <div className="h-12 flex-1 animate-pulse rounded bg-odd" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function LagobetAppContent({ events: initialEvents, feedStatuses: initialFeedStatuses, user, walletBalance, isAdmin, publishedSlip, publishedSlipResult, publishedSlipCode }: ContentProps) {
  const { language } = useLanguage()
  const searchParams = useSearchParams()
  const { data: refreshedFeed, isValidating: feedRefreshing, mutate: retryFeed } = useSWR<PublicFeed>(
    '/api/events/feed', fetchMatchFeed,
    { refreshInterval: 30_000, refreshWhenHidden: false, revalidateOnFocus: true, errorRetryInterval: 10_000 },
  )
  const feedEvents = refreshedFeed?.events ?? initialEvents
  const feedStatuses = refreshedFeed?.feedStatuses ?? initialFeedStatuses
  const { data: liveScores } = useLiveScores(feedEvents.some((event) => event.status === 'live'))
  const events = useMemo(() => applyLiveScoreOverrides(feedEvents, liveScores), [feedEvents, liveScores])
  const tabParam = searchParams.get('tab')
  const activeTab = parseActiveTab(tabParam)
  function setActiveTab(tab: ActiveTab) {
    window.history.pushState(null, '', tab === 'all' ? '/' : `/?tab=${tab}`)
  }
  const [slipOpened, setSlipOpened] = useState(false)
  const slipOpen = slipOpened || tabParam === SLIP_TAB
  function openSlip() {
    setSlipOpened(true)
  }
  function closeSlip() {
    setSlipOpened(false)
    if (tabParam === SLIP_TAB) window.history.replaceState(null, '', '/')
  }
  const [menuOpen, setMenuOpen] = useState(() => searchParams.get('menu') === '1')
  useEffect(() => {
    if (searchParams.get('menu') === '1') window.history.replaceState(null, '', '/')
    const onOpenMenu = () => setMenuOpen(true)
    window.addEventListener(OPEN_MENU_EVENT, onOpenMenu)
    return () => window.removeEventListener(OPEN_MENU_EVENT, onOpenMenu)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const closeOverlays = useEffectEvent(() => {
    setMenuOpen(false)
    closeSlip()
  })
  useEffect(() => {
    if (!menuOpen && !slipOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeOverlays()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen, slipOpen])
  const [sortMode, setSortMode] = useState<SortMode>('upcoming')
  const [sportFilter, setSportFilter] = useState<SportKey | 'all'>('all')
  const [marketTab, setMarketTab] = useState<ListMarketTab>('result')
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all')
  const [betMode, setBetMode] = useState<BetMode>('multiple')
  const [searchOpen, setSearchOpen] = useState(false)
  const singleRequestKeys = useRef<Record<string, string>>({})
  const [selections, setSelections] = useState<Selection[]>([])
  const unavailableSelections = selections.filter((selection) => {
    const current = events.find((event) => event.id === selection.event.id) ?? selection.event
    return isLockedLiveOutcome(current, selection)
  })
  const [rejectedLegs, setRejectedLegs] = useState<Record<string, RejectedLegReason>>({})
  const flaggedSelections = selections.filter((selection) => unavailableSelections.includes(selection) || selectionKey(selection) in rejectedLegs)
  const slipListRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    slipListRef.current?.querySelector('[data-rejected="true"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [rejectedLegs])
  const [stakeInput, setStake] = useState<string | null>(null)
  const { data: publicSettings } = useSWR<PublicSettings>('/api/settings', fetchPublicSettings, { refreshInterval: 60_000 })
  const { data: currentPublishedSlip } = useSWR<PublishedSlipSnapshot>(
    isAdmin ? null : '/api/slips/published',
    fetchPublishedSlip,
    { refreshInterval: 5_000, refreshWhenHidden: false },
  )
  const betLimits = publicSettings?.bets ?? DEFAULT_BET_LIMITS
  const stake = stakeInput ?? String(Math.max(DEFAULT_STAKE, betLimits.min_tzs))
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [stakeError, setStakeError] = useState('')
  const [highBalanceDialogOpen, setHighBalanceDialogOpen] = useState(false)
  const [eventSearch, setEventSearch] = useState('')
  const requestKey = useRef<string | null>(null)
  const [bookingCodeInput, setBookingCodeInput] = useState('')
  const [sharedCode, setSharedCode] = useState<{ code: string; signature: string } | null>(null)
  const [bookingBusy, setBookingBusy] = useState(false)
  const [adminSlipCode, setAdminSlipCode] = useState<string | null>(null)
  const [settlePhone, setSettlePhone] = useState('')
  const [placedTicket, setPlacedTicket] = useState<{ ticket: PlacedTicket; shared: SharedSelection[]; code: string | null } | null>(null)
  const noticeTimer = useRef<number | null>(null)
  const loadedCodeParam = useRef(false)
  const lastAutoLoadedPublishedSlipId = useRef<string | null>(null)
  const autoLoadingPublishedSlipId = useRef<string | null>(null)
  const oddsMovements = useOddsMovement(events)
  const liveClock = useLiveClock(events)
  const router = useRouter()
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, 300_000)
    return () => window.clearInterval(timer)
  }, [router])

  const openMatchId = searchParams.get('match')
  const feedOpenMatch = openMatchId ? events.find((event) => event.id === openMatchId && (event.status === 'live' || event.status === 'open')) ?? null : null
  // The last snapshot keeps the match page open after the fixture leaves the feed.
  const [matchSnapshot, setMatchSnapshot] = useState<EventRow | null>(null)
  if (feedOpenMatch && feedOpenMatch !== matchSnapshot) setMatchSnapshot(feedOpenMatch)
  const openMatch = feedOpenMatch ?? (matchSnapshot?.id === openMatchId ? matchSnapshot : null)
  const liveOpenMatch = feedOpenMatch?.status === 'live' ? feedOpenMatch : null
  const openMatchKey = openMatch?.id ?? null
  const openMatchClosed = feedOpenMatch?.status === 'open' && liveClock !== null && new Date(feedOpenMatch.starts_at).getTime() <= liveClock.now
  const { data: openMatchMarketData, error: marketLoadError, isValidating: marketsRefreshing, mutate: retryMarkets } = useSWR(
    feedOpenMatch && !openMatchClosed ? ['event-markets', feedOpenMatch.id] : null,
    ([, id]) => fetchEventMarkets([id]),
    { refreshInterval: feedOpenMatch?.status === 'live' ? 30_000 : 0, keepPreviousData: false },
  )
  const openMatchMarkets = useMemo(() => {
    if (!feedOpenMatch || openMatchClosed) return []
    const disabled = new Set(feedOpenMatch.disabled_market_ids ?? [])
    const markets = openMatchMarketData?.markets[feedOpenMatch.id] ?? feedOpenMatch.odds_markets ?? []
    return markets.filter((market) => !disabled.has(market.market_id))
  }, [feedOpenMatch, openMatchClosed, openMatchMarketData])
  const listScrollY = useRef(0)
  useEffect(() => {
    if (!openMatchKey) return
    window.scrollTo({ top: 0 })
    return () => window.scrollTo({ top: listScrollY.current })
  }, [openMatchKey])

  function openLiveMatch(eventId: string) {
    listScrollY.current = window.scrollY
    const params = new URLSearchParams(window.location.search)
    params.set('match', eventId)
    window.history.pushState({ lagobetMatch: true }, '', `/?${params.toString()}`)
  }

  function closeLiveMatch() {
    if (window.history.state?.lagobetMatch) {
      window.history.back()
      return
    }
    const params = new URLSearchParams(window.location.search)
    params.delete('match')
    const query = params.toString()
    window.history.replaceState(null, '', query ? `/?${query}` : '/')
  }

  const clockNow = liveClock?.now ?? null
  const scheduleEvents = useMemo(() => events.filter((event) =>
    event.status !== 'open' || clockNow === null || new Date(event.starts_at).getTime() > clockNow,
  ), [events, clockNow])
  const sportEvents = useMemo(() => sportFilter === 'all' ? scheduleEvents : scheduleEvents.filter((event) => event.sport === sportFilter), [scheduleEvents, sportFilter])
  const searchedEvents = useMemo(() => {
    const query = eventSearch.trim().toLocaleLowerCase()
    const today = dayKey(new Date().toISOString())
    return sportEvents.filter((event) => {
      if (query && !`${event.home_team} ${event.away_team} ${event.competition} ${matchShortId(event.id)}`.toLocaleLowerCase().includes(query)) return false
      if (timeFilter === 'all' || event.status === 'live') return true
      if (timeFilter === 'today') return dayKey(event.starts_at) === today
      const kickoff = new Date(event.starts_at).getTime()
      return clockNow !== null && kickoff - clockNow <= SOON_WINDOW_MS
    })
  }, [eventSearch, sportEvents, timeFilter, clockNow])
  const shownEvents = useMemo(() => {
    const filtered = activeTab === 'live'
      ? searchedEvents.filter((event) => event.status === 'live')
      : activeTab === 'all' && !eventSearch.trim()
        ? searchedEvents.filter((event) => event.status !== 'live')
        : searchedEvents
    return [...filtered].sort((left, right) => {
      if (left.status !== right.status) return left.status === 'live' ? -1 : 1
      if (sortMode === 'popular') {
        const popularity = marketTotal(right) - marketTotal(left)
        if (popularity !== 0) return popularity
      }
      const timeOrder = new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
      if (timeOrder !== 0) return timeOrder
      const competitionOrder = left.competition.localeCompare(right.competition)
      if (competitionOrder !== 0) return competitionOrder
      return left.home_team.localeCompare(right.home_team)
    })
  }, [activeTab, eventSearch, searchedEvents, sortMode])
  const listResetKey = `${activeTab}|${sortMode}|${sportFilter}|${eventSearch}|${timeFilter}`
  const marketColumns = LIST_MARKET_TABS.find((tab) => tab.key === marketTab)?.columns ?? ['1', 'X', '2']
  const [visibleState, setVisibleState] = useState({ key: listResetKey, count: LIST_PAGE_SIZE })
  if (visibleState.key !== listResetKey) setVisibleState({ key: listResetKey, count: LIST_PAGE_SIZE })
  const visibleCount = visibleState.key === listResetKey ? visibleState.count : LIST_PAGE_SIZE
  const hiddenEventCount = Math.max(0, shownEvents.length - visibleCount)
  const showMoreEvents = () => setVisibleState((current) => ({ key: current.key, count: current.count + LIST_PAGE_SIZE }))
  const eventViews = useMemo(() => {
    return shownEvents.slice(0, visibleCount).map((event) => {
    const kickoffDate = new Date(event.starts_at)
    const disabledMarketIds = new Set(event.disabled_market_ids ?? [])
    const availableMarkets: OddsMarket[] = (event.odds_markets ?? []).filter((market) => !disabledMarketIds.has(market.market_id))
    const resultMarkets = availableMarkets.filter((market) => matchesMarketCategory('result', market))
    const featuredMarket = resultMarkets.find((candidate) => resultMarkets
      .filter((market) => market.market_id === candidate.market_id && market.market_name === candidate.market_name)
      .every((market) => outcomeRank(outcomeShortLabel(event, market.outcome)) < 3)) ?? resultMarkets[0]
    const featuredOutcomes = featuredMarket
      ? availableMarkets
          .filter((market) => market.market_id === featuredMarket.market_id && market.market_name === featuredMarket.market_name)
          .slice(0, 3)
          .map((market) => ({ market, label: outcomeShortLabel(event, market.outcome) }))
          .sort((left, right) => outcomeRank(left.label) - outcomeRank(right.label))
      : []
    let cells: (OddsMarket | null)[]
    if (marketTab === 'result') {
      cells = featuredOutcomes.length === 2
        ? [featuredOutcomes[0].market, null, featuredOutcomes[1].market]
        : featuredOutcomes.map(({ market }) => market)
    } else {
      const byColumn = new Map<string, OddsMarket>()
      for (const market of availableMarkets) {
        const column = listColumnFor(marketTab, market, event.home_team, event.away_team)
        if (column && !byColumn.has(column)) byColumn.set(column, market)
      }
      cells = marketColumns.map((column) => byColumn.get(column) ?? null)
    }
    return {
      event,
      kickoffTime: kickoffDate.toLocaleTimeString('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }),
      marketCount: event.market_count ?? new Set(availableMarkets.map((market) => `${market.market_id}:${market.market_name}`)).size,
      hasBettingOdds: availableMarkets.length > 0,
      featuredOutcomes,
      cells,
    }
  })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownEvents, visibleCount, marketTab])
  const activeFeedStatus = sportFilter === 'all' ? null : feedStatuses[sportFilter]
  const isInitialFeedLoading = feedRefreshing && feedEvents.length === 0
  const allFeedsUnavailable = sports.filter((sport) => sport.key !== 'formula1').every(({ key }) => ['unavailable', 'missing_key'].includes(feedStatuses[key]))
  const totalOdds = selections.reduce((total, item) => total * item.odds, 1)
  const WIN_BONUS_RATE = 0.07
  const WITHHOLDING_TAX_RATE = 0.15
  const isSingleMode = betMode === 'single' && selections.length > 1
  const stakeValue = Number(stake || 0)
  const totalStake = isSingleMode ? stakeValue * selections.length : stakeValue
  const grossReturn = isSingleMode ? selections.reduce((sum, item) => sum + stakeValue * item.odds, 0) : stakeValue * totalOdds
  const netWinnings = grossReturn - totalStake
  const winBonus = !isSingleMode && selections.length >= 2 ? netWinnings * WIN_BONUS_RATE : 0
  const withholdingTax = isSingleMode
    ? selections.reduce((sum, item) => sum + Math.max(0, stakeValue * item.odds - stakeValue), 0) * WITHHOLDING_TAX_RATE
    : (netWinnings + winBonus) * WITHHOLDING_TAX_RATE
  const payoutAfterTax = grossReturn + winBonus - withholdingTax
  const liveCount = sportEvents.filter((event) => event.status === 'live').length
  const dateGroups = useMemo(() => {
    const groups: {
      key: string
      label: string
      leagues: { key: string; name: string; live: boolean; views: typeof eventViews }[]
    }[] = []
    const dayPositions = new Map<string, number>()
    for (const view of eventViews) {
      const key = dayKey(view.event.starts_at)
      let dayPosition = dayPositions.get(key)
      if (dayPosition === undefined) {
        dayPosition = groups.length
        dayPositions.set(key, dayPosition)
        groups.push({ key, label: dayTag(view.event.starts_at, language), leagues: [] })
      }
      const day = groups[dayPosition]
      const live = view.event.status === 'live'
      const leagueKey = `${live ? 'live' : 'open'}:${view.event.competition}`
      const league = day.leagues.find((item) => item.key === leagueKey)
      if (league) league.views.push(view)
      else day.leagues.push({ key: leagueKey, name: view.event.competition, live, views: [view] })
    }
    return groups
  }, [eventViews, language])
  const menuSports = useMemo(() => sports.map((sport) => ({ ...sport, count: scheduleEvents.filter((event) => event.sport === sport.key).length })), [scheduleEvents])
  const menuLeagues = useMemo(() => {
    const counts = new Map<string, number>()
    for (const event of scheduleEvents) counts.set(event.competition, (counts.get(event.competition) ?? 0) + 1)
    return [...counts]
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))
      .slice(0, 15)
  }, [scheduleEvents])

  function notify(message: string) {
    setNotice(message)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 5000)
  }

  function scrollToMatches() {
    window.requestAnimationFrame(() => {
      document.getElementById('matches')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function navigateToTab(tab: ActiveTab) {
    setActiveTab(tab)
    scrollToMatches()
  }

  function selectMatchTab(key: SortMode | 'live') {
    if (key === 'live') {
      setActiveTab('live')
      return
    }
    setSortMode(key)
    if (activeTab === 'live') setActiveTab('all')
  }

  function goHome() {
    setSportFilter('all')
    setEventSearch('')
    setTimeFilter('all')
    setSortMode('upcoming')
    setActiveTab('all')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function showSport(sport: SportKey) {
    setSportFilter(sport)
    setEventSearch('')
    setTimeFilter('all')
    navigateToTab('sports')
  }

  function showLeague(name: string) {
    setSportFilter('all')
    setEventSearch(name)
    navigateToTab('sports')
  }

  function toggleSelection(event: EventRow, market: OddsMarket) {
    requestKey.current = null
    setSelections((current) => {
      const previous = current.find((item) => item.event.id === event.id)
      if (previous?.market_id === market.market_id && previous.outcome === market.outcome) return current.filter((item) => item.event.id !== event.id)
      return [...current.filter((item) => item.event.id !== event.id), { event, ...market }]
    })
  }

  async function placeBet() {
    if (!user) {
      router.push('/auth?mode=login')
      return
    }
    if (walletBalance !== null && walletBalance > 5_000_000) {
      setHighBalanceDialogOpen(true)
      return
    }
    const amount = Number(stake)
    if (!Number.isSafeInteger(amount) || amount < betLimits.min_tzs || amount > betLimits.max_tzs || selections.length === 0) {
      setStakeError(`Dau lazima liwe kati ya ${money(betLimits.min_tzs)} na ${money(betLimits.max_tzs)}.`)
      return
    }
    const needed = isSingleMode ? amount * selections.length : amount
    if (walletBalance !== null && needed > walletBalance) {
      showInsufficientBalance({ needed, balance: walletBalance })
      return
    }

    if (unavailableSelections.length > 0) {
      setStakeError('Ondoa mechi zisizopatikana kwenye mkeka kabla ya kuweka dau.')
      return
    }
    setStakeError('')
    setRejectedLegs({})
    if (isSingleMode) {
      await placeSingles(amount)
      return
    }
    setBusy(true)
    requestKey.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/bets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stake: amount,
          selections: selections.map(({ event, market_id, outcome }) => ({ event_id: event.id, market_id, outcome })),
          idempotencyKey: requestKey.current,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (result.code === 'withdrawal_required') {
          setHighBalanceDialogOpen(true)
          return
        }
        if (isInsufficientBalanceMessage(result.error)) showInsufficientBalance({ needed: amount, balance: walletBalance })
        else {
          setStakeError(result.error ?? 'Imeshindikana kuweka dau.')
          setRejectedLegs(parseRejectedLegs(result.unavailable))
        }
        return
      }
      requestKey.current = null
      setPlacedTicket({
        ticket: {
          betId: String(result.betId),
          stake: amount,
          totalOdds,
          payout: amount * totalOdds,
          selections: selections.map(({ event, market_name, outcome, odds }) => ({ id: event.id, home: event.home_team, away: event.away_team, market: market_name, outcome, odds })),
        },
        shared: selections.map(({ event, market_id, outcome }) => ({ event_id: event.id, market_id, outcome })),
        code: currentSharedCode,
      })
      setSelections([])
      closeSlip()
      router.refresh()
    } catch {
      setStakeError('Mtandao haupatikani. Jaribu tena; ombi litatumia kitambulisho kilekile.')
    } finally {
      setBusy(false)
    }
  }

  async function placeSingles(amount: number) {
    setBusy(true)
    const remaining: Selection[] = []
    const rejected: Record<string, RejectedLegReason> = {}
    let placed = 0
    let lastError = ''
    for (const [index, selection] of selections.entries()) {
      // Keyed by leg and stake so a retry of the same single reuses its idempotency key.
      const legKey = `${selectionKey(selection)}|${amount}`
      singleRequestKeys.current[legKey] ??= crypto.randomUUID()
      try {
        const response = await fetch('/api/bets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            stake: amount,
            selections: [{ event_id: selection.event.id, market_id: selection.market_id, outcome: selection.outcome }],
            idempotencyKey: singleRequestKeys.current[legKey],
          }),
        })
        const result = await response.json()
        if (response.ok) {
          placed += 1
          delete singleRequestKeys.current[legKey]
          continue
        }
        if (result.code === 'withdrawal_required') {
          remaining.push(selection, ...selections.slice(index + 1))
          setHighBalanceDialogOpen(true)
          break
        }
        remaining.push(selection)
        Object.assign(rejected, parseRejectedLegs(result.unavailable))
        lastError = result.error ?? 'Imeshindikana kuweka dau.'
        if (isInsufficientBalanceMessage(result.error)) {
          remaining.push(...selections.slice(index + 1))
          showInsufficientBalance({ needed: amount, balance: walletBalance })
          break
        }
      } catch {
        remaining.push(selection)
        lastError = 'Mtandao haupatikani. Jaribu tena; dau hilo litatumia kitambulisho kilekile.'
      }
    }
    setBusy(false)
    setSelections(remaining)
    setRejectedLegs(rejected)
    if (placed > 0) {
      notify(`Dau ${placed} za single zimewekwa.`)
      router.refresh()
    }
    if (remaining.length > 0) {
      if (lastError && !isInsufficientBalanceMessage(lastError)) setStakeError(lastError)
    } else {
      closeSlip()
    }
  }

  const selectionSignature = selections.map(({ event, market_id, outcome }) => `${event.id}:${market_id}:${outcome}`).join('|')
  const currentSharedCode = sharedCode?.signature === selectionSignature ? sharedCode.code : null

  async function requestBookingCode(shared: SharedSelection[]): Promise<string | null> {
    if (!user) {
      router.push('/auth?mode=login')
      return null
    }
    setBookingBusy(true)
    try {
      const response = await fetch('/api/booking-codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selections: shared }),
      })
      const result = await response.json()
      if (!response.ok) {
        notify(result.error ?? 'Imeshindikana kutengeneza booking code.')
        return null
      }
      return String(result.code)
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
      return null
    } finally {
      setBookingBusy(false)
    }
  }

  async function createBookingCode() {
    const code = await requestBookingCode(selections.map(({ event, market_id, outcome }) => ({ event_id: event.id, market_id, outcome })))
    if (code) setSharedCode({ code, signature: selectionSignature })
  }

  async function shareTicket() {
    if (!placedTicket) return
    const code = await requestBookingCode(placedTicket.shared)
    if (code) setPlacedTicket((current) => current ? { ...current, code } : current)
  }

  async function copySharedCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      notify('Booking code imenakiliwa.')
    } catch {
      notify(`Booking code: ${code}`)
    }
  }

  async function applySharedSelections(shared: SharedSelection[], options: { successMessage?: string } = {}) {
    const findInFeed = (eventId: string, marketId: number, outcome: string) =>
      events.find((item) => item.id === eventId)?.odds_markets?.find((item) => item.market_id === marketId && item.outcome === outcome)
    const missingIds = [...new Set(shared
      .filter(({ event_id, market_id, outcome }) => events.some((item) => item.id === event_id) && !findInFeed(event_id, market_id, outcome))
      .map(({ event_id }) => event_id))].slice(0, 30)
    let fetched: Record<string, OddsMarket[]> = {}
    if (missingIds.length > 0) {
      try {
        fetched = (await fetchEventMarkets(missingIds)).markets
      } catch {
        notify('Mtandao haupatikani. Jaribu tena.')
        return false
      }
    }
    const loaded = shared.flatMap(({ event_id, market_id, outcome }) => {
      const event = events.find((item) => item.id === event_id)
      const market = findInFeed(event_id, market_id, outcome)
        ?? fetched[event_id]?.find((item) => item.market_id === market_id && item.outcome === outcome)
      if (!event || !market || event.disabled_market_ids?.includes(market_id)) return []
      return [{ event, ...market }]
    })
    if (loaded.length === 0) {
      notify('Mechi za mkeka huu hazipatikani tena.')
      return false
    }
    requestKey.current = null
    setSelections(loaded)
    openSlip()
    notify(loaded.length === shared.length ? options.successMessage ?? 'Mkeka umepakiwa.' : `Mechi ${shared.length - loaded.length} hazipatikani tena, zilizobaki zimepakiwa.`)
    return true
  }

  const loadPendingReuse = useEffectEvent(() => {
    const pending = takePendingSlipReuse()
    if (pending) applySharedSelections(pending)
  })

  useEffect(() => {
    const onReuse = () => loadPendingReuse()
    onReuse()
    window.addEventListener(REUSE_SLIP_EVENT, onReuse)
    return () => window.removeEventListener(REUSE_SLIP_EVENT, onReuse)
  }, [])

  async function publishSlip() {
    setBookingBusy(true)
    try {
      const response = await fetch('/api/admin/slips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selections: selections.map(({ event, market_id, outcome }) => ({ event_id: event.id, market_id, outcome })) }),
      })
      const result = await response.json()
      if (!response.ok) {
        notify(result.error ?? 'Imeshindikana kuchapisha mkeka.')
        return
      }
      setAdminSlipCode(result.code ?? null)
      notify(`Mkeka umechapishwa. Booking code: ${result.code}`)
      router.refresh()
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setBookingBusy(false)
    }
  }

  async function shareAdminSlipCode() {
    const code = adminSlipCode ?? publishedSlipCode
    if (!code) return
    const url = `${window.location.origin}/?code=${encodeURIComponent(code)}`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Mkeka wa Lagobet', text: `Booking code: ${code}`, url })
      } else {
        await navigator.clipboard.writeText(`Booking code: ${code} ${url}`)
        notify('Booking code na link vimenakiliwa.')
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') notify('Imeshindikana kushare booking code.')
    }
  }

  async function settleSlipForPhone(result: 'won' | 'lost') {
    if (result === 'won' && !window.confirm('Mtumiaji huyu atalipwa ushindi wa mkeka huu. Endelea?')) return
    setBookingBusy(true)
    try {
      const response = await fetch('/api/admin/slips/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: settlePhone, result }),
      })
      const payload = await response.json()
      if (!response.ok) {
        notify(payload.error ?? 'Imeshindikana kusuluhisha dau.')
        return
      }
      notify(`Dau ${payload.settled_count} zimesuluhishwa.`)
      setSettlePhone('')
      router.refresh()
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setBookingBusy(false)
    }
  }

  async function unpublishSlip() {
    setBookingBusy(true)
    try {
      const response = await fetch('/api/admin/slips', { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) {
        notify(result.error ?? 'Imeshindikana kuondoa mkeka.')
        return
      }
      notify('Mkeka umeondolewa.')
      router.refresh()
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setBookingBusy(false)
    }
  }

  async function setPublishedSlipResult(result: SlipResult) {
    setBookingBusy(true)
    try {
      const response = await fetch('/api/admin/slips', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ result }),
      })
      const payload = await response.json()
      if (!response.ok) {
        notify(payload.error ?? 'Imeshindikana kubadili matokeo.')
        return
      }
      notify(`Mkeka umewekwa: ${slipResultLabels[result]}.`)
      router.refresh()
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setBookingBusy(false)
    }
  }

  async function loadBetslip(code: string) {
    setBookingBusy(true)
    try {
      const response = await fetch(`/api/booking-codes?code=${encodeURIComponent(code)}`)
      const result = await response.json()
      if (!response.ok) {
        notify(result.error ?? 'Imeshindikana kupakia mkeka.')
        return
      }
      if (await applySharedSelections(result.selections as SharedSelection[])) setBookingCodeInput('')
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setBookingBusy(false)
    }
  }

  const codeParam = searchParams.get('code')
  useEffect(() => {
    if (loadedCodeParam.current || !codeParam) return
    loadedCodeParam.current = true
    void loadBetslip(codeParam.trim().toUpperCase())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeParam])

  const autoLoadPublishedSlip = useEffectEvent(async () => {
    if (isAdmin || codeParam || !currentPublishedSlip?.id || !currentPublishedSlip.selections?.length) return
    if (lastAutoLoadedPublishedSlipId.current === currentPublishedSlip.id
      || autoLoadingPublishedSlipId.current === currentPublishedSlip.id) return
    autoLoadingPublishedSlipId.current = currentPublishedSlip.id
    try {
      const loaded = await applySharedSelections(currentPublishedSlip.selections, {
        successMessage: 'Chaguo mpya zimepakiwa.',
      })
      if (loaded) lastAutoLoadedPublishedSlipId.current = currentPublishedSlip.id
    } finally {
      if (autoLoadingPublishedSlipId.current === currentPublishedSlip.id) autoLoadingPublishedSlipId.current = null
    }
  })

  useEffect(() => {
    void autoLoadPublishedSlip()
  }, [currentPublishedSlip?.id, codeParam])

  function submitBookingCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = bookingCodeInput.trim().toUpperCase()
    if (!code) {
      notify('Weka booking code kwanza.')
      return
    }
    void loadBetslip(code)
  }

  const signedIn = Boolean(user)
  const balanceLabel = walletBalance === null ? 'TZS —' : money(walletBalance)
  const canPlace = selections.length > 0 && unavailableSelections.length === 0 && Number(stake || 0) > 0
  const sportPills = menuSports.filter((sport) => sport.count > 0)
  const activeSportLabel = sports.find((sport) => sport.key === sportFilter)?.label ?? 'mchezo'
  const matchesHeading = activeTab === 'live'
    ? sportFilter === 'all' ? 'Mechi za live' : `Mechi za live za ${activeSportLabel}`
    : sportFilter === 'all' ? 'Ratiba za michezo' : `Mechi za ${activeSportLabel}`
  const isSelected = (event: EventRow, market: OddsMarket) => selections.some((item) => item.event.id === event.id && item.market_id === market.market_id && item.outcome === market.outcome)
  const openMatchMinute = openMatch ? liveMinuteLabel(openMatch, liveClock) : null
  const menuProps = {
    signedIn,
    liveCount,
    sports: menuSports,
    leagues: menuLeagues,
    activeSport: sportFilter,
    onLive: () => navigateToTab('live'),
    onSports: () => navigateToTab('sports'),
    onSport: (key: string) => showSport(key as SportKey),
    onLeague: showLeague,
  }

  function selectTimeFilter(filter: TimeFilter) {
    setSportFilter(filter === 'all' ? 'all' : 'football')
    setEventSearch('')
    setTimeFilter(filter)
    navigateToTab('sports')
  }

  function openLoadCode() {
    openSlip()
    window.setTimeout(() => document.getElementById('booking-code')?.focus(), 250)
  }

  const quickLinks: QuickLink[] = [
    { key: 'today', label: 'Soka ya Leo', onSelect: () => selectTimeFilter('today') },
    { key: 'soon', label: 'Soka ndani ya saa 3', onSelect: () => selectTimeFilter('soon') },
    ...menuLeagues.slice(0, 4).map((league) => ({ key: `league:${league.name}`, label: league.name, onSelect: () => { setTimeFilter('all'); showLeague(league.name) } })),
  ]

  const hotMatches: HotMatch[] = scheduleEvents
    .filter((event) => event.status === 'open' && event.sport === 'football')
    .sort((left, right) => marketTotal(right) - marketTotal(left))
    .slice(0, 10)
    .flatMap((event) => {
      const disabled = new Set(event.disabled_market_ids ?? [])
      const result = (event.odds_markets ?? []).filter((market) => !disabled.has(market.market_id) && matchesMarketCategory('result', market))
      const firstMarket = result[0]
      if (!firstMarket) return []
      const outcomes = result
        .filter((market) => market.market_id === firstMarket.market_id && market.market_name === firstMarket.market_name)
        .map((market) => ({ market, label: outcomeShortLabel(event, market.outcome) }))
        .filter(({ label }) => outcomeRank(label) < 3)
        .sort((left, right) => outcomeRank(left.label) - outcomeRank(right.label))
      if (outcomes.length < 2) return []
      return [{
        id: event.id,
        shortId: matchShortId(event.id),
        competition: event.competition,
        home: event.home_team,
        away: event.away_team,
        timeLabel: new Date(event.starts_at).toLocaleTimeString('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }),
        dayLabel: dayKey(event.starts_at) === dayKey(new Date().toISOString()) ? 'Leo' : new Date(event.starts_at).toLocaleDateString('en-GB', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit' }),
        isHot: event.is_hot === true,
        isBoosted: event.is_boosted === true,
        outcomes: outcomes.map(({ market, label }) => ({
          key: `${market.market_id}:${market.outcome}`,
          label,
          odds: market.odds,
          selected: isSelected(event, market),
          locked: isLockedLiveOutcome(event, market),
          onToggle: () => toggleSelection(event, market),
        })),
        onOpen: () => openLiveMatch(event.id),
      }]
    })

  const liveFootball = scheduleEvents.filter((event) => event.status === 'live' && event.sport === 'football')
  const livePreviewMatches: LivePreviewMatch[] = liveFootball.slice(0, 3).map((event) => {
    const disabled = new Set(event.disabled_market_ids ?? [])
    const result = (event.odds_markets ?? []).filter((market) => !disabled.has(market.market_id) && matchesMarketCategory('result', market))
    const firstMarket = result[0]
    const byLabel = new Map<string, OddsMarket>()
    for (const market of result) {
      if (!firstMarket || market.market_id !== firstMarket.market_id || market.market_name !== firstMarket.market_name) continue
      const label = outcomeShortLabel(event, market.outcome)
      if (outcomeRank(label) < 3 && !byLabel.has(label)) byLabel.set(label, market)
    }
    return {
      id: event.id,
      minuteLabel: liveMinuteLabel(event, liveClock),
      period: event.minute == null ? '' : event.minute <= 45 ? 'H1' : 'H2',
      competition: event.competition,
      home: event.home_team,
      away: event.away_team,
      homeScore: event.home_score ?? null,
      awayScore: event.away_score ?? null,
      marketCount: marketTotal(event),
      outcomes: ['1', 'X', '2'].map((label) => {
        const market = byLabel.get(label)
        if (!market) return null
        return {
          key: `${market.market_id}:${market.outcome}`,
          label,
          odds: market.odds,
          movement: oddsMovements[oddsKey(event.id, market)],
          selected: isSelected(event, market),
          locked: isLockedLiveOutcome(event, market),
          onToggle: () => toggleSelection(event, market),
        }
      }),
      onOpen: () => openLiveMatch(event.id),
    }
  })

  function openSearch() {
    setSearchOpen(true)
    scrollToMatches()
    window.setTimeout(() => document.getElementById('event-search')?.focus(), 350)
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SiteHeader signedIn={signedIn} balanceLabel={balanceLabel} onMenu={() => setMenuOpen(true)} onHome={goHome} onSearch={openSearch} />

      <div className="flex">
        <aside className="no-scrollbar sticky top-13 hidden h-[calc(100vh-3.25rem)] w-[220px] shrink-0 overflow-y-auto border-r border-border bg-card xl:block" aria-label="Urambazaji wa pembeni">
          <SideMenu {...menuProps} />
        </aside>

        {menuOpen && (
          <div className="fixed inset-0 z-50 xl:hidden">
            <button type="button" aria-label="Funga menyu" onClick={() => setMenuOpen(false)} className="absolute inset-0 bg-scrim/50 backdrop-blur-[2px]" />
            <aside role="dialog" aria-modal="true" aria-label="Menyu" className="no-scrollbar absolute inset-y-0 left-0 w-[280px] max-w-[80vw] overflow-y-auto border-r border-border bg-card shadow-2xl motion-safe:animate-[lagobet-drawer-in_0.2s_ease-out]">
              <SideMenu {...menuProps} onClose={() => setMenuOpen(false)} />
            </aside>
          </div>
        )}

        <main className="min-w-0 flex-1">
          {openMatch && (
            <LiveMatchView
              match={openMatch}
              isLive={Boolean(liveOpenMatch)}
              minuteLabel={liveOpenMatch && openMatchMinute !== 'LIVE' ? openMatchMinute : null}
              kickoffLabel={new Date(openMatch.starts_at).toLocaleString('sw-TZ', { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              markets={openMatchMarkets}
              loading={marketsRefreshing && !openMatchMarketData}
              loadError={Boolean(marketLoadError)}
              onRetry={() => { void retryMarkets() }}
              isSelected={(market) => isSelected(openMatch, market)}
              isLocked={(market) => isLockedLiveOutcome(openMatch, market)}
              movementOf={(market) => oddsMovements[oddsKey(openMatch.id, market)]}
              onToggle={(market) => toggleSelection(openMatch, market)}
              onBack={closeLiveMatch}
            />
          )}
          <div hidden={Boolean(openMatch)}>
          {activeTab === 'all' && (
            <>
              <HomeTop liveCount={liveCount} quickLinks={quickLinks} onAllSports={() => setMenuOpen(true)} onLive={() => navigateToTab('live')} onLoadCode={openLoadCode} />
              <HotMatches matches={hotMatches} publishedCode={publishedSlipCode} onLoadCode={openLoadCode} onSearch={openSearch} />
              <LivePreview matches={livePreviewMatches} total={liveFootball.length} onAll={() => navigateToTab('live')} />
            </>
          )}
          <section id="matches" className="scroll-mt-13" aria-labelledby="matches-heading">
            <h2 id="matches-heading" className="sr-only">{matchesHeading}</h2>
            <div className="sticky top-13 z-10 bg-card shadow-sm">
              <div className="flex items-center gap-1 border-b border-border bg-ticket-summary px-2 text-on-media" role="group" aria-label="Chuja mechi">
                {MATCH_TABS.map((tab) => {
                  const active = tab.key === 'live' ? activeTab === 'live' : activeTab !== 'live' && sortMode === tab.key
                  return (
                    <button key={tab.key} type="button" aria-pressed={active} onClick={() => selectMatchTab(tab.key)} className={`-mb-px flex items-center gap-1.5 border-b-[3px] px-2.5 py-2.5 text-base font-black tracking-tight transition ${active ? 'border-up text-on-media' : 'border-transparent text-on-media/70 hover:text-on-media'}`}>
                      {tab.key === 'live' && <span className="size-2 rounded-full bg-crash motion-safe:animate-pulse" aria-hidden="true" />}
                      {tab.label}
                      {tab.key === 'live' && liveCount > 0 && <span className="text-xs font-bold text-crash">{liveCount}</span>}
                    </button>
                  )
                })}
                <button type="button" onClick={() => setSearchOpen((open) => !open)} aria-expanded={searchOpen} aria-controls="event-search-bar" aria-label="Tafuta timu au ligi" className="ml-auto grid size-9 place-items-center rounded-full text-muted-foreground transition hover:text-foreground">
                  <Search size={18} aria-hidden="true" />
                </button>
              </div>
              {searchOpen && (
                <div id="event-search-bar" className="border-b border-border px-2 py-2">
                  <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-muted-foreground focus-within:border-primary">
                    <Search size={15} aria-hidden="true" className="shrink-0" />
                    <span className="sr-only">Tafuta timu au ligi</span>
                    <input id="event-search" type="search" value={eventSearch} onChange={(input) => setEventSearch(input.target.value)} placeholder="Tafuta timu au ligi" className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground" />
                    {eventSearch && <button type="button" onClick={() => setEventSearch('')} aria-label="Futa utafutaji" className="text-muted-foreground hover:text-foreground"><X size={15} aria-hidden="true" /></button>}
                  </label>
                </div>
              )}
              <div className="no-scrollbar flex gap-4 overflow-x-auto border-b border-border bg-card px-3" role="group" aria-label="Chagua mchezo">
                <button type="button" onClick={() => setSportFilter('all')} aria-pressed={sportFilter === 'all'} className={sportTabClass(sportFilter === 'all')}>Zote</button>
                {sportPills.map((sport) => (
                  <button key={sport.key} type="button" onClick={() => setSportFilter(sport.key)} aria-pressed={sportFilter === sport.key} className={sportTabClass(sportFilter === sport.key)}>{sport.label}</button>
                ))}
              </div>
              <div className="flex items-center gap-2 px-2 py-1.5">
                <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto" role="group" aria-label="Chagua soko">
                  {LIST_MARKET_TABS.map((tab) => (
                    <button key={tab.key} type="button" aria-pressed={marketTab === tab.key} onClick={() => setMarketTab(tab.key)} className={`h-9 shrink-0 border-b-2 px-3 text-xs font-bold transition ${marketTab === tab.key ? 'border-up text-up' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{tab.label}</button>
                  ))}
                </div>
                {timeFilter !== 'all' && (
                  <button type="button" onClick={() => setTimeFilter('all')} className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2.5 text-[11px] font-bold text-brand-text">
                    {timeFilter === 'today' ? 'Leo' : 'Saa 3'}
                    <X size={12} aria-hidden="true" />
                    <span className="sr-only">Ondoa kichujio cha muda</span>
                  </button>
                )}
              </div>
              <div className="flex items-center bg-surface px-3 py-1 text-[11px] font-bold text-muted-foreground" aria-hidden="true">
                <span className="flex-1" />
                <span className="flex w-1/2 max-w-64 gap-1 text-center">
                  {marketColumns.map((column) => <span key={column} className="flex-1 truncate">{column}</span>)}
                </span>
              </div>
            </div>

            <div className="flex flex-col pb-3">
              {dateGroups.length === 0 ? (
                <div className="bg-card px-5 py-10 text-center" aria-live="polite" aria-busy={isInitialFeedLoading}>
                  <CalendarDays size={28} className="mx-auto text-muted-foreground" aria-hidden="true" />
                  <button type="button" onClick={() => { void retryFeed() }} disabled={feedRefreshing} className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-60">
                    {feedRefreshing ? 'Inapakia mechi...' : 'Pakia mechi tena'}
                  </button>
                  <h3 className="mt-4 text-base font-bold">{isInitialFeedLoading ? 'Tunaangalia ratiba ya mechi...' : activeTab === 'live' ? 'Hakuna mechi za live kwa sasa' : activeFeedStatus === 'limited' ? 'Ratiba ya Formula 1 haipatikani kwenye mpango huu' : activeFeedStatus === 'missing_key' ? 'Unganisha The Odds API' : activeFeedStatus === 'unavailable' || (sportFilter === 'all' && allFeedsUnavailable) ? 'Feed haipatikani kwa sasa' : 'Hakuna mechi kwenye ratiba kwa sasa'}</h3>
                  {!isInitialFeedLoading && <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{sportFilter === 'formula1' && activeFeedStatus === 'limited' ? 'Formula 1 haipatikani kwenye orodha ya michezo inayotolewa na The Odds API kwa sasa.' : activeFeedStatus === 'missing_key' ? 'ODDS_API_KEY haipo. Weka API key ya The Odds API ili kupakia ratiba na odds.' : activeFeedStatus === 'unavailable' || (sportFilter === 'all' && allFeedsUnavailable) ? 'Imeshindikana kupata ratiba kutoka kwa mtoa data. Jaribu tena baadaye.' : activeTab === 'live' ? 'Hakuna mechi inayoendelea kwenye mchezo huu kwa sasa.' : 'Hakuna mechi zinazolingana na vichujio ulivyochagua.'}</p>}
                </div>
              ) : dateGroups.map((dayGroup) => (
                <section key={dayGroup.key} aria-labelledby={`match-day-${dayGroup.key}`}>
                  <h3 id={`match-day-${dayGroup.key}`} className="bg-background px-3 py-1.5 text-xs font-bold capitalize text-muted-foreground">{dayGroup.label}</h3>
                  <ul className="bg-card">
                    {dayGroup.leagues.flatMap((group) => group.views).map(({ event, kickoffTime, marketCount, hasBettingOdds, cells }) => {
                      const isLive = event.status === 'live'
                      const hasScore = event.home_score != null && event.away_score != null
                      const fixture = `${event.home_team} dhidi ya ${event.away_team}`
                      return (
                        <li key={event.id} className="border-b border-border px-3 py-2">
                          <div className="flex items-center gap-2 text-[11px]">
                            <MatchTags isHot={event.is_hot === true} isBoosted={event.is_boosted === true} />
                            {isLive ? (
                              <span className="font-mono font-bold tabular-nums text-up">{liveMinuteLabel(event, liveClock)}</span>
                            ) : (
                              <span className="font-mono font-bold tabular-nums text-foreground">{kickoffTime}</span>
                            )}
                            <span className="shrink-0 text-muted-foreground">{`ID ${matchShortId(event.id)}`}</span>
                            <span className="min-w-0 truncate text-muted-foreground">{event.competition}</span>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <button type="button" onClick={() => openLiveMatch(event.id)} disabled={!hasBettingOdds && !isLive} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
                              <span className="flex items-center gap-1.5">
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={event.home_team}>{event.home_team}</span>
                                {hasScore && <span className="font-mono text-sm font-bold tabular-nums">{event.home_score}</span>}
                              </span>
                              <span className="flex items-center gap-1.5">
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={event.away_team}>{event.away_team}</span>
                                {hasScore && <span className="font-mono text-sm font-bold tabular-nums">{event.away_score}</span>}
                              </span>
                              {hasBettingOdds && <span className="flex items-center text-[11px] font-semibold text-muted-foreground">{`+${marketCount}`}<ChevronRight size={12} aria-hidden="true" /></span>}
                              <span className="sr-only">{`Fungua masoko yote ya ${fixture}`}</span>
                            </button>
                            <div className="flex w-[54%] shrink-0 gap-1">
                              {cells.map((market, index) => {
                                if (!market) return <span key={`empty-${index}`} className="grid h-12 flex-1 place-items-center rounded bg-odd/60 text-sm text-muted-foreground"><span aria-hidden="true">–</span><span className="sr-only">Haipatikani</span></span>
                                const selected = isSelected(event, market)
                                const locked = isLockedLiveOutcome(event, market)
                                return (
                                  <button key={`${market.market_id}:${market.outcome}`} type="button" disabled={locked} aria-pressed={selected} aria-label={`${marketColumns[index] ?? market.outcome}, ${fixture}, odds ${market.odds.toFixed(2)}`} onClick={() => toggleSelection(event, market)} className={oddCellClass(selected)}>
                                    {locked ? <Lock size={13} aria-hidden="true" /> : <OddsValue odds={market.odds} movement={oddsMovements[oddsKey(event.id, market)]} selected={selected} />}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
              {hiddenEventCount > 0 && <div className="px-2 pt-2"><LoadMore remaining={hiddenEventCount} onLoadMore={showMoreEvents} /></div>}
            </div>
          </section>

          <SiteFooter signedIn={signedIn} onMatches={() => navigateToTab('sports')} onLive={() => navigateToTab('live')} />
          </div>
        </main>

        <aside id="bet-slip" aria-label="Betslip" className={`${slipOpen ? 'fixed inset-0 z-[60] flex' : 'hidden'} flex-col justify-end xl:sticky xl:inset-auto xl:top-13 xl:z-auto xl:flex xl:h-[calc(100vh-3.25rem)] xl:w-[320px] xl:shrink-0 xl:justify-start xl:border-l xl:border-border`}>
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={closeSlip} className="absolute inset-0 bg-scrim/60 xl:hidden" />
          <div role={slipOpen ? 'dialog' : undefined} aria-modal={slipOpen ? true : undefined} aria-label="Betslip" className="relative flex h-[84dvh] max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] min-h-0 flex-col overflow-hidden rounded-t-2xl bg-background shadow-2xl motion-safe:animate-[lagobet-sheet-up_0.36s_cubic-bezier(0.22,1,0.36,1)] xl:h-full xl:max-h-none xl:rounded-none xl:shadow-none xl:animate-none">
          <div className="flex shrink-0 items-center gap-2.5 bg-slip-header px-3 py-2.5 text-on-media">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-on-media font-mono text-sm font-black text-header">{selections.length}</span>
            <h2 className="text-base font-extrabold tracking-tight">Betslip</h2>
            <button type="button" onClick={closeSlip} aria-label="Funga betslip" className="mx-auto grid size-8 place-items-center rounded-full text-on-media transition hover:bg-on-media/10 xl:hidden">
              <ChevronDown size={22} aria-hidden="true" />
            </button>
            {user ? (
              <span className="ml-auto shrink-0 text-[11px] font-semibold text-on-media/75 xl:ml-auto">Salio <span className="font-mono text-xs tabular-nums text-on-media">{balanceLabel}</span></span>
            ) : (
              <span className="ml-auto flex shrink-0 items-center gap-3 text-xs font-bold">
                <a href="/auth?mode=signup" className="hover:underline">Jisajili</a>
                <span className="h-3 w-px bg-on-media/40" aria-hidden="true" />
                <a href="/auth?mode=login" className="hover:underline">Ingia</a>
              </span>
            )}
          </div>

          <div className="flex shrink-0 gap-1 bg-slip-header px-2 pt-1" role="tablist" aria-label="Aina ya dau">
            {(['single', 'multiple'] as const).map((mode) => {
              const active = mode === 'single' ? isSingleMode || selections.length === 1 : !isSingleMode && selections.length !== 1
              return (
                <button key={mode} type="button" role="tab" aria-selected={active} onClick={() => { requestKey.current = null; setBetMode(mode) }} className={`h-10 flex-1 rounded-t-lg text-sm font-bold transition ${active ? 'bg-background text-foreground' : 'bg-slip-inactive text-on-media/80 hover:bg-on-media/15'}`}>
                  {mode === 'single' ? 'Single' : 'Multiple'}
                </button>
              )
            })}
          </div>

          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <form onSubmit={submitBookingCode} className="flex items-center gap-2 border-b border-border bg-card px-3 py-2.5">
              <label htmlFor="booking-code" className="shrink-0 text-xs font-bold text-muted-foreground">Load Code</label>
              <input id="booking-code" type="text" autoComplete="off" autoCapitalize="characters" maxLength={12} value={bookingCodeInput} onChange={(event) => setBookingCodeInput(event.target.value.toUpperCase())} placeholder="Weka booking code" className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 font-mono text-sm font-bold uppercase tracking-widest text-foreground placeholder:font-sans placeholder:font-medium placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground" />
              <button type="submit" disabled={bookingBusy} className="h-10 shrink-0 rounded-lg bg-foreground px-4 text-sm font-bold text-background transition hover:opacity-90 disabled:opacity-60">{bookingBusy ? '…' : 'Load'}</button>
            </form>

            {isAdmin && (
              <div className="flex flex-col gap-3 border-b border-border px-3 py-3">
                {publishedSlip && publishedSlip.length > 0 && (
                  <div className="rounded-xl border border-primary/50 bg-card p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Mkeka uliotangazwa</p>
                    <p className="mt-2 text-sm font-extrabold text-foreground">{slipResultLabels[publishedSlipResult]}</p>
                    <button type="button" onClick={() => applySharedSelections(publishedSlip)} disabled={bookingBusy} className="mt-3 min-h-11 w-full rounded-xl border border-primary px-4 text-sm font-extrabold text-brand-text transition hover:bg-primary/10 disabled:opacity-60">Pakia chaguo</button>
                  </div>
                )}
                {isAdmin && <div className="grid gap-2">
                  <button type="button" onClick={publishSlip} disabled={bookingBusy || selections.length === 0} className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-extrabold text-primary-foreground transition hover:brightness-105 disabled:opacity-60">Chapisha mkeka kwa watumiaji</button>
                  {publishedSlip && <>
                    <div className="rounded-xl border border-border bg-card p-3">
                      <p className="text-xs font-bold text-muted-foreground">Booking code ya kushare</p>
                      <p className="mt-1 font-mono text-xl font-black tracking-[0.2em] text-foreground">{adminSlipCode ?? publishedSlipCode ?? '—'}</p>
                      <button type="button" onClick={shareAdminSlipCode} disabled={bookingBusy || !(adminSlipCode ?? publishedSlipCode)} className="mt-3 min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-extrabold text-primary-foreground transition hover:brightness-105 disabled:opacity-60">Share booking code</button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['pending', 'won', 'lost'] as const).map((result) => <button key={result} type="button" aria-pressed={publishedSlipResult === result} onClick={() => setPublishedSlipResult(result)} disabled={bookingBusy} className={`min-h-11 rounded-xl border px-2 text-sm font-bold transition disabled:opacity-60 ${publishedSlipResult === result ? 'border-primary bg-primary/15 text-brand-text' : 'border-border bg-card text-foreground'}`}>{result === 'pending' ? 'Pending' : result === 'won' ? 'Won' : 'Lost'}</button>)}
                    </div>
                  </>}
                  {publishedSlip && <div className="grid gap-2 rounded-xl border border-border bg-card p-3">
                    <label htmlFor="settle-phone" className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Suluhisha dau za mtumiaji</label>
                    <input id="settle-phone" type="tel" inputMode="tel" autoComplete="off" value={settlePhone} onChange={(event) => setSettlePhone(event.target.value)} placeholder="Mf. 0712345678" className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground" />
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => settleSlipForPhone('won')} disabled={bookingBusy || !settlePhone.trim()} className="min-h-11 rounded-xl bg-primary px-3 text-sm font-extrabold text-primary-foreground transition hover:brightness-105 disabled:opacity-60">Mshinde</button>
                      <button type="button" onClick={() => settleSlipForPhone('lost')} disabled={bookingBusy || !settlePhone.trim()} className="min-h-11 rounded-xl border border-border px-3 text-sm font-bold text-foreground transition disabled:opacity-60">Ashindwe</button>
                    </div>
                  </div>}
                  {publishedSlip && <button type="button" onClick={unpublishSlip} disabled={bookingBusy} className="min-h-11 w-full rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground transition disabled:opacity-60">Ondoa mkeka uliochapishwa</button>}
                </div>}
              </div>
            )}

            {selections.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <Ticket size={36} aria-hidden="true" className="text-muted-foreground" />
                <p className="mt-2 text-sm font-extrabold">Betslip yako iko tupu</p>
                <p className="max-w-60 text-xs leading-relaxed text-muted-foreground">Gusa odds yoyote kuongeza chaguo, au weka booking code hapo juu.</p>
                <button type="button" onClick={() => { closeSlip(); scrollToMatches() }} className="mt-3 h-11 rounded-lg bg-primary px-8 text-sm font-extrabold text-primary-foreground transition hover:brightness-105">Angalia mechi</button>
              </div>
            ) : (
              <>
                {unavailableSelections.length > 0 && <p role="alert" className="bg-crash px-3 py-1.5 text-center text-xs font-bold text-on-media">Baadhi ya mechi hazipatikani tena. Ziondoe ili uweke dau.</p>}
                <ul ref={slipListRef} className="bg-card">
                  {selections.map((selection) => {
                    const { event, market_name, outcome, odds } = selection
                    const rejectedReason = rejectedLegs[selectionKey(selection)]
                    const unavailable = flaggedSelections.includes(selection)
                    return (
                      <li key={event.id} data-rejected={unavailable} className={`flex items-start gap-2.5 border-b px-3 py-2.5 ${unavailable ? 'border-crash bg-crash/10' : 'border-border'}`}>
                        <button type="button" aria-label={`Ondoa dau la ${event.home_team} dhidi ya ${event.away_team}`} onClick={() => { requestKey.current = null; setSelections((items) => items.filter((item) => item.event.id !== event.id)) }} className="mt-0.5 grid size-6 shrink-0 place-items-center text-foreground transition hover:text-crash">
                          <X size={18} aria-hidden="true" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="min-w-0 truncate text-sm font-bold">{outcome}</p>
                            <span className="shrink-0 font-mono text-base font-bold tabular-nums">{odds.toFixed(2)}</span>
                          </div>
                          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-foreground">
                            {event.status === 'live' && <span className="shrink-0 rounded-sm bg-up px-1 text-[10px] font-black uppercase leading-4 text-on-media">Live</span>}
                            <span className="truncate">{`${event.home_team} vs ${event.away_team}`}</span>
                            {event.status === 'live' && event.home_score != null && event.away_score != null && <span className="shrink-0 font-mono font-bold tabular-nums text-up">{`${event.home_score}-${event.away_score}`}</span>}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">{market_name}</p>
                          {isSingleMode && <p className="mt-1 text-[11px] font-semibold text-muted-foreground">{`Dau ${money(stakeValue)} · Utapata ${money(stakeValue * odds)}`}</p>}
                          {unavailable && <p className="mt-1 text-xs font-bold text-crash">{rejectedReason ? rejectedLegLabels[rejectedReason] : 'Haipatikani tena — ondoa chaguo hili'}</p>}
                        </div>
                      </li>
                    )
                  })}
                </ul>

                {!isSingleMode && selections.length >= 1 && (
                  <div className="mx-3 mt-3 overflow-hidden rounded-full bg-up/15">
                    <p className="relative px-3 py-1 text-center text-[11px] font-bold text-up">
                      <span className="absolute inset-y-0 left-0 rounded-full bg-up/40" style={{ width: `${Math.min(100, selections.length * 20)}%` }} aria-hidden="true" />
                      <span className="relative">{selections.length >= 2 ? `Win bonus ${percentLabel(WIN_BONUS_RATE)} imewashwa` : 'Ongeza mechi 1 zaidi kupata win bonus'}</span>
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-3 px-3 pb-4 pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="stake" className="text-sm font-semibold">{isSingleMode ? 'Dau kwa kila mechi' : 'Jumla ya dau'}</label>
                    <div className="flex w-40 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 focus-within:border-primary">
                      <span className="text-xs font-bold text-muted-foreground">TZS</span>
                      <input id="stake" inputMode="numeric" type="number" min={betLimits.min_tzs} max={betLimits.max_tzs} step="1" placeholder="0" aria-describedby="stake-limits stake-error" aria-invalid={Boolean(stakeError)} value={stake} onChange={(event) => { requestKey.current = null; setStakeError(''); setStake(event.target.value) }} className="h-10 min-w-0 flex-1 bg-transparent text-right font-mono text-lg font-bold text-foreground outline-none placeholder:text-muted-foreground" />
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Kiasi cha haraka">
                    {stakePresetsFor(betLimits.min_tzs, betLimits.max_tzs).map((value) => <button key={value} type="button" aria-pressed={Number(stake) === value} aria-label={money(value)} onClick={() => { requestKey.current = null; setStakeError(''); setStake(String(value)) }} className={`h-8 rounded-md border font-mono text-sm font-bold transition ${Number(stake) === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-primary/60'}`}>{presetLabel(value)}</button>)}
                  </div>
                  <p id="stake-limits" className="-mt-1 text-[11px] text-muted-foreground">{`Kiwango: min ${betLimits.min_tzs.toLocaleString('en-US')} · max ${betLimits.max_tzs.toLocaleString('en-US')}`}</p>
                  {stakeError && <p id="stake-error" role="alert" className="rounded-lg border border-crash/40 bg-crash/10 p-2.5 text-xs font-semibold leading-relaxed text-crash">{stakeError}</p>}

                  <dl className="flex flex-col gap-1.5 text-sm">
                    {isSingleMode
                      ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Jumla ya dau</dt><dd className="font-mono font-bold tabular-nums">{money(totalStake)}</dd></div>
                      : <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Odds jumla</dt><dd className="font-mono font-bold tabular-nums">{totalOdds.toFixed(2)}</dd></div>}
                    {winBonus > 0 && <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{`Win bonus ${percentLabel(WIN_BONUS_RATE)}`}</dt><dd className="font-mono font-bold tabular-nums text-up">{`+${money(winBonus)}`}</dd></div>}
                    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{`Kodi ${percentLabel(WITHHOLDING_TAX_RATE)}`}</dt><dd className="font-mono font-bold tabular-nums">{`-${money(withholdingTax)}`}</dd></div>
                  </dl>
                  <div className="flex items-baseline justify-between gap-3 rounded-md bg-up/15 px-3 py-2.5">
                    <span className="text-sm font-extrabold">Utapata</span>
                    <span className="font-mono text-lg font-bold tabular-nums text-up">{money(payoutAfterTax)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => { requestKey.current = null; setRejectedLegs({}); setSelections([]) }} aria-label="Futa betslip yote" className="grid size-10 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition hover:text-crash">
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                    {currentSharedCode ? (
                      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-dashed border-primary px-2.5 py-1.5">
                        <span className="min-w-0 flex-1 truncate font-mono text-base font-bold tracking-widest text-brand-text">{currentSharedCode}</span>
                        <button type="button" onClick={() => copySharedCode(currentSharedCode)} className="h-8 rounded-md border border-border px-2.5 text-xs font-bold">Nakili</button>
                        <a href={`https://wa.me/?text=${encodeURIComponent(`Mkeka wangu wa Lagobet: ${currentSharedCode}. Ingiza code hii kwenye bet slip kupata mechi zilezile.`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center rounded-md bg-secondary px-2.5 text-xs font-bold text-secondary-foreground">WhatsApp</a>
                      </div>
                    ) : (
                      <button type="button" onClick={createBookingCode} disabled={bookingBusy} className="h-10 min-w-0 flex-1 rounded-lg border border-border text-xs font-bold uppercase tracking-wide transition hover:border-primary disabled:opacity-60">{bookingBusy ? 'Inatengenezwa…' : 'Book bet / Share'}</button>
                    )}
                  </div>

                  {flaggedSelections.length > 0 && <button type="button" onClick={() => { requestKey.current = null; setStakeError(''); setRejectedLegs({}); setSelections((items) => items.filter((item) => !flaggedSelections.includes(item))) }} className="min-h-10 w-full rounded-lg border border-crash bg-crash/10 px-4 text-xs font-extrabold uppercase tracking-wide text-crash transition hover:bg-crash/20">Ondoa mechi zenye alama nyekundu</button>}
                  <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground"><ShieldCheck size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-text" /> Huduma hii ni ya watu wenye miaka 18 na zaidi. Cheza kwa uwajibikaji.</p>
                </div>
              </>
            )}
          </div>

          {selections.length > 0 && (
            <div className="shrink-0 border-t border-border bg-card p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
              <button type="button" onClick={placeBet} disabled={busy || unavailableSelections.length > 0} className={`flex h-13 w-full flex-col items-center justify-center rounded-lg transition disabled:cursor-not-allowed ${!user || canPlace ? 'bg-up text-on-media hover:brightness-105' : 'bg-odd text-muted-foreground'}`}>
                <span className="text-base font-extrabold">{busy ? 'Inatumwa…' : user ? (isSingleMode ? `Weka dau ${selections.length}` : 'Weka dau') : 'Ingia ili kubeti'}</span>
                {user && !busy && <span className="font-mono text-xs font-bold tabular-nums opacity-80">{money(totalStake)}</span>}
              </button>
            </div>
          )}
          </div>
        </aside>
      </div>

      {!slipOpen && !menuOpen && (
        <button type="button" onClick={openSlip} aria-label={`Fungua betslip, machaguo ${selections.length}${selections.length > 0 ? `, odds ${totalOdds.toFixed(2)}` : ''}`} className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3 z-[45] flex size-15 flex-col items-center justify-center rounded-full bg-slip-header text-on-media shadow-xl ring-4 ring-slip-header/25 transition active:scale-95 xl:hidden">
          {selections.length > 0
            ? <span className="max-w-13 truncate font-mono text-sm font-bold tabular-nums">{totalOdds >= 1000 ? `${Math.round(totalOdds / 100) / 10}K` : totalOdds.toFixed(2)}</span>
            : <Ticket size={24} aria-hidden="true" />}
          <span className="absolute -right-0.5 -top-0.5 grid h-6 min-w-6 place-items-center rounded-full border-2 border-up bg-card px-1 text-[11px] font-black leading-none text-foreground">{selections.length}</span>
        </button>
      )}

      <Toast message={notice} />
      <HighBalanceWithdrawalDialog open={highBalanceDialogOpen} onClose={() => setHighBalanceDialogOpen(false)} />
      {placedTicket && <BetPlacedDialog ticket={placedTicket.ticket} bookingCode={placedTicket.code} shareBusy={bookingBusy} onShare={shareTicket} onClose={() => setPlacedTicket(null)} />}
      <BetResultWatcher enabled={signedIn} />
    </div>
  )
}
