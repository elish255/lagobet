'use client'

import { FormEvent, Suspense, use, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useLanguage } from '@/components/language-provider'
import { REUSE_SLIP_EVENT, takePendingSlipReuse } from '@/lib/reuse-slip'
import CasinoGames from '@/components/casino/casino-games'
import HeroCarousel from '@/components/home/hero-carousel'
import JackpotCards from '@/components/home/jackpot-cards'
import SideMenu from '@/components/home/side-menu'
import SiteFooter from '@/components/home/site-footer'
import SiteHeader from '@/components/home/site-header'
import TeamCrest from '@/components/home/team-crest'
import LiveMatchView from '@/components/home/live-match-view'
import { MarketOutcomeButton, OddsValue, pillClass, type OddsMovement } from '@/components/home/market-odds'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, CalendarDays, ChevronRight, LoaderCircle, Lock, Search, ShieldCheck, Ticket, X } from 'lucide-react'
import { isLockedLiveOutcome } from '@/lib/live-odds-lock'
import { groupMarketsByName, marketCategories, matchesMarketCategory, type OddsMarket } from '@/lib/markets'
import { applyLiveScoreOverrides } from '@/lib/live-scores'
import { useLiveScores } from '@/components/use-live-scores'
import useSWR from 'swr'
import { DEFAULT_BET_LIMITS, fetchPublicSettings, type PublicSettings } from '@/lib/settings'
import { isInsufficientBalanceMessage, showInsufficientBalance } from '@/lib/insufficient-balance'
import { BetPlacedDialog, BetResultWatcher, Toast, type PlacedTicket } from '@/components/bet-popups'

type SportKey = 'football' | 'afl' | 'baseball' | 'basketball' | 'cricket' | 'formula1' | 'golf' | 'handball' | 'hockey' | 'mma' | 'nba' | 'nfl' | 'rugby' | 'tennis' | 'volleyball'
type EventRow = {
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
  odds_markets?: OddsMarket[]
  disabled_market_ids?: number[]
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
export type HomeFeed = {
  events: EventRow[]
  feedStatuses: Record<SportKey, FeedStatus>
  isAdmin: boolean
  publishedSlip: SharedSelection[] | null
  publishedSlipResult: SlipResult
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

type LiveClock = { receivedAt: number; now: number }

function useLiveClock(events: EventRow[]) {
  const [clock, setClock] = useState<LiveClock | null>(null)

  useEffect(() => {
    const receivedAt = Date.now()
    setClock({ receivedAt, now: receivedAt })
    const timer = window.setInterval(() => setClock({ receivedAt, now: Date.now() }), 30_000)
    return () => window.clearInterval(timer)
  }, [events])

  return clock
}

function liveMinuteLabel(event: EventRow, clock: LiveClock | null) {
  const kickoff = new Date(event.starts_at).getTime()
  if (!clock || event.sport !== 'football' || !Number.isFinite(kickoff)) return event.minute != null ? `${event.minute}'` : 'LIVE'
  const sinceKickoff = Math.floor((clock.now - kickoff) / 60_000)
  const kickoffEstimate = sinceKickoff <= 45 ? sinceKickoff : sinceKickoff < 60 ? 45 : sinceKickoff - 15
  const sinceReceipt = Math.floor((clock.now - clock.receivedAt) / 60_000)
  const ticked = event.minute == null ? null : event.minute <= 45 ? Math.min(45, event.minute + sinceReceipt) : event.minute + sinceReceipt
  const minute = Math.max(ticked ?? 0, kickoffEstimate)
  if (minute < 1) return event.minute != null ? `${event.minute}'` : 'LIVE'
  return minute > 90 ? "90+'" : `${minute}'`
}

const marketTotal = (event: EventRow) => new Set((event.odds_markets ?? []).map((market) => market.market_id)).size

type SortMode = 'upcoming' | 'popular'
const MATCH_TABS: { key: SortMode | 'live'; label: string }[] = [
  { key: 'upcoming', label: 'Zijazo' },
  { key: 'popular', label: 'Maarufu' },
  { key: 'live', label: 'Live' },
]

const oddButtonClass = (selected: boolean) => `flex h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-50 min-[400px]:w-11 min-[400px]:flex-none sm:w-14 ${selected ? 'border-primary bg-primary/15' : 'border-border bg-odd hover:border-primary/60'}`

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

function MatchFeedFallback() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-24 pt-6" aria-busy="true" aria-live="polite">
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <LoaderCircle className="size-5 shrink-0 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground" role="status">Inapakia mechi na odds…</p>
      </div>
      <div className="flex flex-col gap-3" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex h-24 items-center gap-3 rounded-xl border border-border bg-card px-4">
            <div className="flex flex-1 flex-col gap-3">
              <div className="h-3 w-2/5 animate-pulse rounded-full bg-muted" />
              <div className="h-4 w-3/4 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="h-12 w-16 animate-pulse rounded-lg bg-muted" />
          </div>
        ))}
      </div>
    </section>
  )
}

function LagobetAppContent({ events: initialEvents, feedStatuses, user, walletBalance, isAdmin, publishedSlip, publishedSlipResult }: ContentProps) {
  const { language } = useLanguage()
  const searchParams = useSearchParams()
  const { data: liveScores } = useLiveScores(initialEvents.some((event) => event.status === 'live'))
  const events = useMemo(() => applyLiveScoreOverrides(initialEvents, liveScores), [initialEvents, liveScores])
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
  const [menuOpen, setMenuOpen] = useState(false)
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
  const betLimits = publicSettings?.bets ?? DEFAULT_BET_LIMITS
  const stake = stakeInput ?? String(Math.max(DEFAULT_STAKE, betLimits.min_tzs))
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [stakeError, setStakeError] = useState('')
  const [expandedEvents, setExpandedEvents] = useState<string[]>([])
  const [eventSearch, setEventSearch] = useState('')
  const [marketCategory, setMarketCategory] = useState<string>('all')
  const [marketSearches, setMarketSearches] = useState<Record<string, string>>({})
  const requestKey = useRef<string | null>(null)
  const [bookingCodeInput, setBookingCodeInput] = useState('')
  const [sharedCode, setSharedCode] = useState<{ code: string; signature: string } | null>(null)
  const [bookingBusy, setBookingBusy] = useState(false)
  const [settlePhone, setSettlePhone] = useState('')
  const [placedTicket, setPlacedTicket] = useState<{ ticket: PlacedTicket; shared: SharedSelection[]; code: string | null } | null>(null)
  const noticeTimer = useRef<number | null>(null)
  const loadedCodeParam = useRef(false)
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
  const liveOpenMatch = openMatchId ? events.find((event) => event.id === openMatchId && event.status === 'live') ?? null : null
  // The last live snapshot keeps the match page open after the fixture leaves the live feed.
  const [matchSnapshot, setMatchSnapshot] = useState<EventRow | null>(null)
  if (liveOpenMatch && liveOpenMatch !== matchSnapshot) setMatchSnapshot(liveOpenMatch)
  const openMatch = liveOpenMatch ?? (matchSnapshot?.id === openMatchId ? matchSnapshot : null)
  const openMatchKey = openMatch?.id ?? null
  const openMatchMarkets = useMemo(() => {
    if (!liveOpenMatch) return []
    const disabled = new Set(liveOpenMatch.disabled_market_ids ?? [])
    return (liveOpenMatch.odds_markets ?? []).filter((market) => !disabled.has(market.market_id))
  }, [liveOpenMatch])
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
    return query ? sportEvents.filter((event) => `${event.home_team} ${event.away_team} ${event.competition}`.toLocaleLowerCase().includes(query)) : sportEvents
  }, [eventSearch, sportEvents])
  const shownEvents = useMemo(() => {
    const filtered = activeTab === 'live' ? searchedEvents.filter((event) => event.status === 'live') : searchedEvents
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
  }, [activeTab, searchedEvents, sortMode])
  const eventViews = useMemo(() => {
    return shownEvents.map((event) => {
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
    return {
      event,
      kickoffTime: kickoffDate.toLocaleTimeString('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }),
      availableMarkets,
      marketCount: new Set(availableMarkets.map((market) => `${market.market_id}:${market.market_name}`)).size,
      hasBettingOdds: availableMarkets.length > 0,
      availableCategories: marketCategories.filter((category) => category.key === 'all' || availableMarkets.some((market) => matchesMarketCategory(category.key, market))),
      featuredOutcomes,
    }
  })
  }, [shownEvents])
  const activeFeedStatus = sportFilter === 'all' ? null : feedStatuses[sportFilter]
  const allFeedsUnavailable = sports.filter((sport) => sport.key !== 'formula1').every(({ key }) => ['unavailable', 'missing_key'].includes(feedStatuses[key]))
  const totalOdds = selections.reduce((total, item) => total * item.odds, 1)
  const WIN_BONUS_RATE = 0.07
const WITHHOLDING_TAX_RATE = 0.15
const grossReturn = Number(stake || 0) * totalOdds
const netWinnings = grossReturn - Number(stake || 0)
const winBonus = selections.length >= 2 ? netWinnings * WIN_BONUS_RATE : 0
const withholdingTax = (netWinnings + winBonus) * WITHHOLDING_TAX_RATE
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
    setSortMode('upcoming')
    setActiveTab('all')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function showSport(sport: SportKey) {
    setSportFilter(sport)
    setEventSearch('')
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
    const amount = Number(stake)
    if (!Number.isSafeInteger(amount) || amount < betLimits.min_tzs || amount > betLimits.max_tzs || selections.length === 0) {
      setStakeError(`Dau lazima liwe kati ya ${money(betLimits.min_tzs)} na ${money(betLimits.max_tzs)}.`)
      return
    }
    if (walletBalance !== null && amount > walletBalance) {
      showInsufficientBalance({ needed: amount, balance: walletBalance })
      return
    }

    if (unavailableSelections.length > 0) {
      setStakeError('Ondoa mechi zisizopatikana kwenye mkeka kabla ya kuweka dau.')
      return
    }
    setStakeError('')
    setRejectedLegs({})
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

  function applySharedSelections(shared: SharedSelection[]) {
    const loaded = shared.flatMap(({ event_id, market_id, outcome }) => {
      const event = events.find((item) => item.id === event_id)
      const market = event?.odds_markets?.find((item) => item.market_id === market_id && item.outcome === outcome)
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
    notify(loaded.length === shared.length ? 'Mkeka umepakiwa.' : `Mechi ${shared.length - loaded.length} hazipatikani tena, zilizobaki zimepakiwa.`)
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
      notify('Mkeka umechapishwa kwa watumiaji.')
      router.refresh()
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setBookingBusy(false)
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
      if (applySharedSelections(result.selections as SharedSelection[])) setBookingCodeInput('')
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
  const selectedCategory = marketCategories.find((category) => category.key === marketCategory) ?? marketCategories[0]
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader signedIn={signedIn} balanceLabel={balanceLabel} onMenu={() => setMenuOpen(true)} onHome={goHome} />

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
              markets={openMatchMarkets}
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
              <HeroCarousel onMatches={scrollToMatches} onLive={() => navigateToTab('live')} />
              <JackpotCards />
              <CasinoGames variant="scroll" />
            </>
          )}

          <section id="matches" className="scroll-mt-13" aria-labelledby="matches-heading">
            <h2 id="matches-heading" className="sr-only">{matchesHeading}</h2>
            <div className="sticky top-13 z-10 border-b border-border bg-card">
              <div className="flex" role="group" aria-label="Chuja mechi">
                {MATCH_TABS.map((tab) => {
                  const active = tab.key === 'live' ? activeTab === 'live' : activeTab !== 'live' && sortMode === tab.key
                  return (
                    <button key={tab.key} type="button" aria-pressed={active} onClick={() => selectMatchTab(tab.key)} className={`-mb-px flex flex-1 items-center justify-center gap-1.5 border-b-2 px-1 py-3 text-[11px] font-bold uppercase tracking-wider transition ${active ? 'border-primary text-brand-text' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
                      {tab.label}
                      {tab.key === 'live' && liveCount > 0 && <span className="rounded-md bg-crash/15 px-1.5 py-0.5 text-[10px] font-bold leading-none text-crash">{liveCount}</span>}
                    </button>
                  )
                })}
              </div>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-2.5 py-2" role="group" aria-label="Chagua mchezo">
                <button type="button" onClick={() => setSportFilter('all')} aria-pressed={sportFilter === 'all'} className={pillClass(sportFilter === 'all')}>Zote</button>
                {sportPills.map((sport) => (
                  <button key={sport.key} type="button" onClick={() => setSportFilter(sport.key)} aria-pressed={sportFilter === sport.key} className={pillClass(sportFilter === sport.key)}>
                    {sport.label} <span className="ml-0.5 font-mono tabular-nums opacity-70">{sport.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 px-2 pt-2">
              <label className="flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-muted-foreground focus-within:border-primary">
                <Search size={15} aria-hidden="true" className="shrink-0" />
                <span className="sr-only">Tafuta timu au ligi</span>
                <input type="search" value={eventSearch} onChange={(input) => setEventSearch(input.target.value)} placeholder="Tafuta timu au ligi" className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground" />
              </label>
              {activeTab !== 'live' && liveCount > 0 && (
                <div className="flex items-center justify-between gap-3 px-1 pt-1">
                  <p className="flex items-center gap-1.5 text-xs font-bold">
                    <span className="size-2 rounded-full bg-crash motion-safe:animate-pulse" aria-hidden="true" />
                    Live sasa
                    <span className="rounded-full bg-crash/15 px-2 py-0.5 text-[11px] font-bold text-crash">{`${liveCount} mechi`}</span>
                  </p>
                  <button type="button" onClick={() => navigateToTab('live')} className="text-xs font-bold text-brand-text">Zote →</button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 px-2 pb-3 pt-2">
              {dateGroups.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card px-5 py-10 text-center">
                  <CalendarDays size={28} className="mx-auto text-muted-foreground" aria-hidden="true" />
                  <h3 className="mt-4 text-base font-bold">{activeTab === 'live' ? 'Hakuna mechi za live kwa sasa' : activeFeedStatus === 'limited' ? 'Ratiba ya Formula 1 haipatikani kwenye mpango huu' : activeFeedStatus === 'missing_key' ? 'Unganisha The Odds API' : activeFeedStatus === 'unavailable' || (sportFilter === 'all' && allFeedsUnavailable) ? 'Feed haipatikani kwa sasa' : 'Hakuna mechi kwenye ratiba kwa sasa'}</h3>
                  <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{sportFilter === 'formula1' && activeFeedStatus === 'limited' ? 'Formula 1 haipatikani kwenye orodha ya michezo inayotolewa na The Odds API kwa sasa.' : activeFeedStatus === 'missing_key' ? 'ODDS_API_KEY haipo. Weka API key ya The Odds API ili kupakia ratiba na odds.' : activeFeedStatus === 'unavailable' || (sportFilter === 'all' && allFeedsUnavailable) ? 'Imeshindikana kupata ratiba kutoka kwa mtoa data. Hakiki ODDS_API_KEY, sports zinazopatikana kwenye mpango wako, na region ya EU, kisha ujaribu tena.' : activeTab === 'live' ? 'Hakuna mechi inayoendelea kwenye mchezo huu kwa sasa.' : 'Hakuna mechi zijazo zilizorudishwa na API katika kipindi hiki. Hatutengenezi ratiba za kubuni.'}</p>
                </div>
              ) : dateGroups.map((dayGroup) => (
                <section key={dayGroup.key} className="flex flex-col gap-2" aria-labelledby={`match-day-${dayGroup.key}`}>
                  <header className="flex items-center gap-2 border-b border-border px-1 pb-2">
                    <CalendarDays size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <h3 id={`match-day-${dayGroup.key}`} className="text-sm font-bold capitalize">{dayGroup.label}</h3>
                  </header>
                  {dayGroup.leagues.map((group) => (
                    <article key={group.key} className="overflow-hidden rounded-2xl border border-border bg-card">
                      <header className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5">
                        <h4 className="flex min-w-0 items-center gap-2 text-xs font-bold">
                          {group.live && <span className="shrink-0 rounded bg-crash px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-on-media">Live</span>}
                          <span className="truncate">{group.name}</span>
                        </h4>
                        <span className="shrink-0 text-[11px] font-medium text-muted-foreground">{`${group.views.length} mechi`}</span>
                      </header>
                      <ul>
                    {group.views.map(({ event, kickoffTime, availableMarkets, marketCount, hasBettingOdds, availableCategories, featuredOutcomes }) => {
                      const marketSearch = marketSearches[event.id] ?? ''
                      const normalizedMarketSearch = marketSearch.trim().toLocaleLowerCase()
                      const visibleMarkets = availableMarkets.filter((market) => {
                        const inCategory = matchesMarketCategory(selectedCategory.key, market)
                        const matchesSearch = !normalizedMarketSearch || `${market.market_name} ${market.outcome}`.toLocaleLowerCase().includes(normalizedMarketSearch)
                        return inCategory && matchesSearch
                      })
                      const marketGroups = groupMarketsByName(visibleMarkets)
                      const isLive = event.status === 'live'
                      const isExpanded = !isLive && expandedEvents.includes(event.id)
                      const hasScore = event.home_score != null && event.away_score != null
                      const fixture = `${event.home_team} dhidi ya ${event.away_team}`
                      const fixtureSummary = (
                        <>
                          <span className="flex w-12 shrink-0 flex-col items-center text-center leading-tight">
                            {isLive ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-crash/15 px-1.5 py-1 font-mono text-xs font-bold tabular-nums text-crash">
                                <span className="size-1.5 rounded-full bg-crash motion-safe:animate-pulse" aria-hidden="true" />
                                {liveMinuteLabel(event, liveClock)}
                              </span>
                            ) : (
                              <>
                                <span className="font-mono text-base font-bold tabular-nums">{kickoffTime}</span>
                              </>
                            )}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                            <span className="flex items-center gap-2">
                              <TeamCrest name={event.home_team} />
                              <span className="min-w-0 flex-1 truncate text-[13px] font-bold" title={event.home_team}>{event.home_team}</span>
                              {hasScore && <span className="font-mono text-sm font-bold tabular-nums text-brand-text">{event.home_score}</span>}
                            </span>
                            <span className="flex items-center gap-2">
                              <TeamCrest name={event.away_team} />
                              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted-foreground" title={event.away_team}>{event.away_team}</span>
                              {hasScore && <span className="font-mono text-sm font-bold tabular-nums text-brand-text">{event.away_score}</span>}
                            </span>
                          </span>
                        </>
                      )
                      return (
                        <li key={event.id} className="border-t border-border first:border-t-0">
                          <div className="flex flex-col gap-2 px-3 py-2.5 min-[400px]:flex-row min-[400px]:items-center">
                            {isLive ? (
                              <button type="button" onClick={() => openLiveMatch(event.id)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left">
                                {fixtureSummary}
                                <span className="sr-only">Fungua mechi ya live</span>
                              </button>
                            ) : (
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">{fixtureSummary}</div>
                            )}
                            <div className="flex shrink-0 items-stretch gap-1">
                              {featuredOutcomes.length > 0 ? featuredOutcomes.map(({ market, label }) => {
                                const selected = isSelected(event, market)
                                const locked = isLockedLiveOutcome(event, market)
                                return (
                                  <button key={`${market.market_id}:${market.outcome}`} type="button" disabled={locked} aria-pressed={selected} aria-label={`${market.outcome}, ${fixture}, odds ${market.odds.toFixed(2)}`} onClick={() => toggleSelection(event, market)} className={oddButtonClass(selected)}>
                                    <span className="max-w-full truncate px-0.5 text-[10px] font-bold leading-none text-muted-foreground">{label}</span>
                                    <span className={`font-mono text-[15px] font-bold leading-none ${selected ? 'text-brand-text' : 'text-foreground'}`}>
                                      {locked ? <Lock size={13} aria-hidden="true" /> : <OddsValue odds={market.odds} movement={oddsMovements[oddsKey(event.id, market)]} selected={selected} />}
                                    </span>
                                  </button>
                                )
                              }) : <p className="flex min-h-11 flex-1 items-center rounded-lg bg-odd px-3 text-xs text-muted-foreground">{hasBettingOdds ? 'Fungua masoko kuona odds' : 'Ratiba tu · odds za mchezo huu bado hazijaunganishwa.'}</p>}
                              {hasBettingOdds && isLive && (
                                <button type="button" aria-label={`Fungua mechi ya live ya ${fixture}`} onClick={() => openLiveMatch(event.id)} className="grid h-11 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:text-foreground">
                                  <ChevronRight size={18} aria-hidden="true" />
                                </button>
                              )}
                              {hasBettingOdds && !isLive && (
                                <button type="button" aria-expanded={isExpanded} aria-controls={`markets-${event.id}`} aria-label={isExpanded ? 'Funga masoko' : `Masoko yote ${marketCount} ya ${fixture}`} onClick={() => setExpandedEvents((current) => current.includes(event.id) ? current.filter((id) => id !== event.id) : [...current, event.id])} className="flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-[10px] font-semibold text-muted-foreground transition hover:text-foreground">
                                  <span>Masoko</span>
                                  <span className="font-mono tabular-nums">{marketCount}</span>
                                  <ChevronRight size={16} aria-hidden="true" className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                                </button>
                              )}
                            </div>
                          </div>
                          {hasBettingOdds && isExpanded && (
                            <section id={`markets-${event.id}`} className="flex flex-col gap-3 border-t border-border bg-surface px-3 py-3" aria-label={`Masoko ya ${fixture}`}>
                              <label className="flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-muted-foreground focus-within:border-primary">
                                <Search size={15} aria-hidden="true" className="shrink-0" />
                                <span className="sr-only">Tafuta soko au matokeo</span>
                                <input type="search" value={marketSearch} onChange={(input) => setMarketSearches((current) => ({ ...current, [event.id]: input.target.value }))} placeholder="Tafuta soko au matokeo" className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground" />
                              </label>
                              <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="group" aria-label="Aina za masoko">
                                {availableCategories.map((category) => {
                                  const count = category.key === 'all' ? availableMarkets.length : availableMarkets.filter((market) => matchesMarketCategory(category.key, market)).length
                                  return <button key={category.key} type="button" onClick={() => setMarketCategory(category.key)} aria-pressed={marketCategory === category.key} className={pillClass(marketCategory === category.key)}>{category.label} <span className="ml-0.5 font-mono tabular-nums opacity-70">{count}</span></button>
                                })}
                              </div>
                              {marketGroups.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">Hakuna masoko katika kundi hili kwa sasa.</p> : marketGroups.map(([groupKey, markets]) => (
                                <div key={groupKey} className="flex flex-col gap-2">
                                  <h4 className="text-xs font-bold text-foreground">{markets[0].market_name}</h4>
                                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                                    {markets.map((market) => (
                                      <MarketOutcomeButton
                                        key={`${market.market_id}:${market.outcome}`}
                                        market={market}
                                        selected={isSelected(event, market)}
                                        locked={isLockedLiveOutcome(event, market)}
                                        movement={oddsMovements[oddsKey(event.id, market)]}
                                        onToggle={() => toggleSelection(event, market)}
                                      />
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </section>
                          )}
                        </li>
                      )
                    })}
                      </ul>
                    </article>
                  ))}
                </section>
              ))}
            </div>
          </section>

          <SiteFooter signedIn={signedIn} onMatches={() => navigateToTab('sports')} onLive={() => navigateToTab('live')} />
          </div>
        </main>

        <aside id="bet-slip" aria-label="Betslip" className={`${slipOpen ? 'fixed inset-0 z-50 flex motion-safe:animate-[lagobet-sheet-up_0.2s_ease-out]' : 'hidden'} flex-col bg-background xl:sticky xl:inset-auto xl:top-13 xl:z-auto xl:flex xl:h-[calc(100vh-3.25rem)] xl:w-[300px] xl:shrink-0 xl:animate-none xl:border-l xl:border-border`}>
          <div className="flex shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3 py-3">
            <button type="button" onClick={closeSlip} aria-label="Funga betslip" className="grid size-8 shrink-0 place-items-center rounded-lg text-foreground transition hover:bg-odd xl:hidden">
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <h2 className="min-w-0 flex-1 text-base font-extrabold tracking-tight">Betslip <span className="text-xs font-semibold text-muted-foreground">{`${selections.length} legs`}</span></h2>
            {user && <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">Salio <span className="font-mono text-xs tabular-nums text-foreground">{balanceLabel}</span></span>}
          </div>

          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <form onSubmit={submitBookingCode} className="border-b border-border bg-surface px-3 pb-3.5 pt-3">
              <label htmlFor="booking-code" className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Load booking code</label>
              <div className="mt-2 flex gap-2">
                <input id="booking-code" type="text" autoComplete="off" autoCapitalize="characters" maxLength={12} value={bookingCodeInput} onChange={(event) => setBookingCodeInput(event.target.value.toUpperCase())} placeholder="Mf. ABC12345" className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 font-mono text-base font-bold uppercase tracking-widest text-foreground placeholder:font-semibold placeholder:normal-case placeholder:text-muted-foreground" />
                <button type="submit" disabled={bookingBusy} className="h-11 shrink-0 rounded-xl border border-border bg-odd px-4 text-sm font-bold text-foreground transition hover:border-primary disabled:opacity-60">{bookingBusy ? '…' : 'Load'}</button>
              </div>
            </form>

            {((publishedSlip && publishedSlip.length > 0) || isAdmin) && (
              <div className="flex flex-col gap-3 border-b border-border px-3 py-3">
                {publishedSlip && publishedSlip.length > 0 && <div className="rounded-xl border border-primary/50 bg-card p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Mkeka wa admin</p>
                  <p className="mt-1 text-sm text-muted-foreground">Mechi {publishedSlip.length} zimechapishwa na admin.</p>
                  <p className="mt-2 text-sm font-extrabold text-foreground">{slipResultLabels[publishedSlipResult]}</p>
                  <button type="button" onClick={() => applySharedSelections(publishedSlip)} disabled={bookingBusy} className="mt-3 min-h-11 w-full rounded-xl border border-primary px-4 text-sm font-extrabold text-brand-text transition hover:bg-primary/10 disabled:opacity-60">Pakia mkeka wa admin</button>
                </div>}
                {isAdmin && <div className="grid gap-2">
                  <button type="button" onClick={publishSlip} disabled={bookingBusy || selections.length === 0} className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-extrabold text-primary-foreground transition hover:brightness-105 disabled:opacity-60">Chapisha mkeka kwa watumiaji</button>
                  {publishedSlip && <div className="grid grid-cols-3 gap-2">
                    {(['pending', 'won', 'lost'] as const).map((result) => <button key={result} type="button" aria-pressed={publishedSlipResult === result} onClick={() => setPublishedSlipResult(result)} disabled={bookingBusy} className={`min-h-11 rounded-xl border px-2 text-sm font-bold transition disabled:opacity-60 ${publishedSlipResult === result ? 'border-primary bg-primary/15 text-brand-text' : 'border-border bg-card text-foreground'}`}>{result === 'pending' ? 'Pending' : result === 'won' ? 'Won' : 'Lost'}</button>)}
                  </div>}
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
                <span className="grid size-13 place-items-center rounded-2xl border border-border bg-card font-mono text-xl font-bold text-muted-foreground">0</span>
                <p className="mt-2 text-sm font-extrabold">Betslip yako iko tupu</p>
                <p className="max-w-60 text-xs leading-relaxed text-muted-foreground">Gusa odds yoyote kuongeza chaguo, au weka booking code hapo juu.</p>
                <button type="button" onClick={() => { closeSlip(); scrollToMatches() }} className="mt-3 h-11 rounded-xl bg-primary px-8 text-sm font-extrabold text-primary-foreground transition hover:brightness-105">Angalia mechi</button>
              </div>
            ) : (
              <>
                <div className="flex justify-end border-b border-border px-3 py-2.5">
                  <button type="button" onClick={() => { requestKey.current = null; setSelections([]) }} className="text-xs font-bold text-crash">Futa betslip</button>
                </div>
                <ul ref={slipListRef}>
                  {selections.map((selection) => {
                    const { event, market_name, outcome, odds } = selection
                    const rejectedReason = rejectedLegs[selectionKey(selection)]
                    const unavailable = flaggedSelections.includes(selection)
                    return (
                      <li key={event.id} data-rejected={unavailable} className={`flex items-start gap-2.5 border-b px-3 py-3 ${unavailable ? 'border-crash bg-crash/15 ring-2 ring-inset ring-crash' : 'border-border'}`}>
                        <button type="button" aria-label={`Ondoa dau la ${event.home_team} dhidi ya ${event.away_team}`} onClick={() => { requestKey.current = null; setSelections((items) => items.filter((item) => item.event.id !== event.id)) }} className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground transition hover:text-crash">
                          <X size={13} aria-hidden="true" />
                        </button>
                        <div className="min-w-0 flex-1">
                          {event.status === 'live' && <p className="mb-1 flex flex-wrap items-center gap-2 font-mono text-xs font-bold tabular-nums text-crash">
                            <span className="rounded bg-crash px-1.5 py-0.5 font-sans text-[10px] font-black uppercase tracking-wider text-on-media">Live</span>
                            {liveMinuteLabel(event, liveClock)}
                            {event.home_score != null && event.away_score != null && <span>{event.home_score} - {event.away_score}</span>}
                          </p>}
                          <p className="truncate text-sm font-bold">{`${event.home_team} vs ${event.away_team}`}</p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">{`${market_name} · ${outcome}`}</p>
                          {unavailable && <p className="mt-1 text-xs font-bold text-crash">{rejectedReason ? rejectedLegLabels[rejectedReason] : 'Haipatikani tena — ondoa chaguo hili'}</p>}
                        </div>
                        <span className="shrink-0 font-mono text-base font-bold tabular-nums text-brand-text">{odds.toFixed(2)}</span>
                      </li>
                    )
                  })}
                </ul>

                <div className="flex flex-col gap-3 px-3 pb-5 pt-3.5">
                  {currentSharedCode ? <div className="flex flex-col gap-2 rounded-xl border border-dashed border-primary bg-card p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Booking code yako</p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-2xl font-bold tracking-widest text-brand-text">{currentSharedCode}</span>
                      <button type="button" onClick={() => copySharedCode(currentSharedCode)} className="min-h-10 rounded-lg border border-border px-3 text-xs font-bold transition hover:border-primary">Nakili</button>
                    </div>
                    <a href={`https://wa.me/?text=${encodeURIComponent(`Mkeka wangu wa Lagobet: ${currentSharedCode}. Ingiza code hii kwenye bet slip kupata mechi zilezile.`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-secondary px-3 text-xs font-extrabold text-secondary-foreground transition hover:brightness-110">Share on WhatsApp</a>
                  </div> : <button type="button" onClick={createBookingCode} disabled={bookingBusy} className="min-h-11 w-full rounded-xl border border-border bg-card px-4 text-xs font-extrabold uppercase tracking-wide text-foreground transition hover:border-primary disabled:opacity-60">{bookingBusy ? 'Inatengenezwa…' : 'Share / Book bet'}</button>}

                  <div>
                    <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 focus-within:border-primary">
                      <label htmlFor="stake" className="font-mono text-sm font-bold text-muted-foreground">TZS<span className="sr-only"> — kiasi cha dau</span></label>
                      <input id="stake" inputMode="numeric" type="number" min={betLimits.min_tzs} max={betLimits.max_tzs} step="1" placeholder="0" aria-describedby="stake-limits stake-error" aria-invalid={Boolean(stakeError)} value={stake} onChange={(event) => { requestKey.current = null; setStakeError(''); setStake(event.target.value) }} className="h-12 min-w-0 flex-1 bg-transparent font-mono text-2xl font-bold tracking-wide text-foreground outline-none placeholder:text-muted-foreground" />
                      <span id="stake-limits" className="shrink-0 text-[11px] font-semibold text-muted-foreground">{`min ${betLimits.min_tzs.toLocaleString('en-US')} · max ${betLimits.max_tzs.toLocaleString('en-US')}`}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Kiasi cha haraka">
                      {stakePresetsFor(betLimits.min_tzs, betLimits.max_tzs).map((value) => <button key={value} type="button" aria-pressed={Number(stake) === value} aria-label={money(value)} onClick={() => { requestKey.current = null; setStakeError(''); setStake(String(value)) }} className={`h-9 rounded-[10px] border font-mono text-sm font-bold tracking-wide transition ${Number(stake) === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-primary/60'}`}>{presetLabel(value)}</button>)}
                    </div>
                    {stakeError && <p id="stake-error" role="alert" className="mt-2 rounded-xl border border-crash/40 bg-crash/10 p-2.5 text-xs font-semibold leading-relaxed text-crash">{stakeError}</p>}
                  </div>

                  <dl className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-xs">
                    <div className="flex items-baseline justify-between gap-3"><dt className="font-semibold text-muted-foreground">Odds jumla</dt><dd className="font-mono text-sm font-bold tabular-nums">{totalOdds.toFixed(2)}</dd></div>
                    <div className="flex items-baseline justify-between gap-3"><dt className="font-semibold text-muted-foreground">Ushindi</dt><dd className="font-mono text-sm font-bold tabular-nums">{money(netWinnings)}</dd></div>
                    {winBonus > 0 && <div className="flex items-baseline justify-between gap-3"><dt className="font-semibold text-muted-foreground">{`Win bonus ${percentLabel(WIN_BONUS_RATE)}`}</dt><dd className="font-mono text-sm font-bold tabular-nums text-up">{`+${money(winBonus)}`}</dd></div>}
                    <div className="flex items-baseline justify-between gap-3"><dt className="font-semibold text-muted-foreground">{`Kodi ${percentLabel(WITHHOLDING_TAX_RATE)}`}</dt><dd className="font-mono text-sm font-bold tabular-nums">{`-${money(withholdingTax)}`}</dd></div>
                    <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-2.5"><dt className="text-sm font-extrabold text-foreground">Utapata</dt><dd className="font-mono text-xl font-bold leading-none tabular-nums text-brand-text">{money(payoutAfterTax)}</dd></div>
                  </dl>

                  {unavailableSelections.length > 0 && <p role="alert" className="rounded-xl border border-crash/40 bg-crash/10 p-2.5 text-xs font-semibold leading-relaxed text-crash">Baadhi ya mechi hazipatikani tena. Ziondoe ili uweke dau.</p>}

                  {flaggedSelections.length > 0 && <button type="button" onClick={() => { requestKey.current = null; setStakeError(''); setRejectedLegs({}); setSelections((items) => items.filter((item) => !flaggedSelections.includes(item))) }} className="min-h-11 w-full rounded-xl border border-crash bg-crash/10 px-4 text-xs font-extrabold uppercase tracking-wide text-crash transition hover:bg-crash/20">Ondoa mechi zenye alama nyekundu</button>}

                  <button type="button" onClick={placeBet} disabled={busy || unavailableSelections.length > 0} className={`h-13 w-full rounded-xl text-sm font-extrabold uppercase tracking-wide transition disabled:cursor-not-allowed ${!user || canPlace ? 'bg-primary text-primary-foreground hover:brightness-105' : 'bg-odd text-muted-foreground'}`}>
                    {busy ? 'Inatumwa…' : user ? 'Weka dau' : 'Ingia ili kubeti'}
                  </button>
                  <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldCheck size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-text" /> Huduma hii ni ya watu wenye miaka 18 na zaidi. Cheza kwa uwajibikaji.</p>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {!slipOpen && !menuOpen && (
        <>
          <p className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 bg-gradient-to-r from-pitch-from to-pitch-to px-4 py-2 text-center text-xs font-semibold text-on-media/90 xl:hidden">
            Mechi 2+ kwenye mkeka zinapata <strong className="font-extrabold text-on-media">{`Win Bonus ya ${percentLabel(WIN_BONUS_RATE)}.`}</strong>
          </p>
          <button type="button" onClick={openSlip} aria-label={`Fungua betslip, machaguo ${selections.length}`} className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-4 z-[45] flex size-16 flex-col items-center justify-center gap-0.5 rounded-full border-[3px] border-on-media/20 bg-gradient-to-br from-fab-from to-fab-to text-on-media shadow-xl xl:hidden">
            <Ticket size={22} aria-hidden="true" />
            <span className="text-[9px] font-black uppercase leading-none tracking-wider">Betslip</span>
            {selections.length > 0 && <span className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full border-2 border-card bg-primary px-1 text-[11px] font-black leading-none text-primary-foreground">{selections.length}</span>}
          </button>
        </>
      )}

      <Toast message={notice} />
      {placedTicket && <BetPlacedDialog ticket={placedTicket.ticket} bookingCode={placedTicket.code} shareBusy={bookingBusy} onShare={shareTicket} onClose={() => setPlacedTicket(null)} />}
      <BetResultWatcher enabled={signedIn} />
    </div>
  )
}
