'use client'

import { FormEvent, Suspense, use, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { REUSE_SLIP_EVENT, takePendingSlipReuse } from '@/lib/reuse-slip'
import Link from 'next/link'
import SportsCarousel from '@/components/sports-carousel'
import JackpotBanner from '@/components/jackpot-banner'
import LiveUpdates, { type LiveUpdateItem } from '@/components/live-updates'
import CasinoGames from '@/components/casino/casino-games'
import { useRouter, useSearchParams } from 'next/navigation'
import { Activity, ArrowDown, ArrowUp, Bomb, CalendarDays, CircleHelp, Clock3, ClipboardList, Dices, Gamepad2, Gift, House, Languages, Lock, Plane, ShieldCheck, Ticket, Trophy, Wallet, X } from 'lucide-react'
import { AppInstallButton } from '@/components/app-install'
import { useLanguage } from '@/components/language-provider'
import { setBetslipCount } from '@/components/bottom-nav'
import { isLockedLiveOutcome } from '@/lib/live-odds-lock'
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
type OddsMarket = { market_id: number; market_name: string; outcome: string; odds: number }
type Selection = { event: EventRow; market_id: number; market_name: string; outcome: string; odds: number }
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
const marketCategories = [
  { key: 'all', label: 'ALL MARKETS', ids: null as number[] | null },
  { key: 'result', label: 'MATCH RESULT', ids: [1, 2, 3, 13] },
  { key: 'double', label: 'DOUBLE CHANCE', ids: [12, 20, 33] },
  { key: 'handicap', label: 'HANDICAP', ids: [] },
  { key: 'other', label: 'OTHER MARKETS', ids: [4, 7, 8, 9, 11, 14, 15, 18, 19, 21, 22, 24, 26, 32, 34, 35, 36, 39, 45, 47, 48, 49, 50, 54, 55, 56, 57, 58, 60, 63, 72, 73, 74, 77, 78, 80, 85, 109, 111, 112, 113] },
  { key: 'goals', label: 'GOALS & TOTALS', ids: [5, 6, 16, 17, 38, 40, 41, 42, 46] },
  { key: 'score', label: 'CORRECT SCORE', ids: [10, 31] },
] as const

function matchesMarketCategory(categoryKey: string, market: OddsMarket): boolean {
  const name = market.market_name.toLowerCase()
  if (categoryKey === 'result') return /1x2|match result|full.?time result|winner/.test(name) || [1, 2, 3, 13].includes(market.market_id)
  if (categoryKey === 'double') return /double chance/.test(name) || [12, 20, 33].includes(market.market_id)
  if (categoryKey === 'handicap') return /handicap|spread|winning margin/.test(name)
  if (categoryKey === 'goals') return /over.?under|total goals|both teams to score|btts|goal line/.test(name) || [5, 6, 16, 17, 38, 40, 41, 42, 46].includes(market.market_id)
  if (categoryKey === 'score') return /correct score/.test(name) || [10, 31].includes(market.market_id)
  if (categoryKey === 'other') return !matchesMarketCategory('result', market) && !matchesMarketCategory('double', market) && !matchesMarketCategory('handicap', market) && !matchesMarketCategory('goals', market) && !matchesMarketCategory('score', market)
  return true
}
function outcomeShortLabel(event: EventRow, outcome: string) {
  const value = outcome.trim().toLowerCase()
  if (['1', 'home', 'sare-1', event.home_team.toLowerCase()].includes(value)) return '1'
  if (['x', 'draw', 'sare', 'tie'].includes(value)) return 'X'
  if (['2', 'away', event.away_team.toLowerCase()].includes(value)) return '2'
  return outcome
}

const outcomeRank = (label: string) => ({ '1': 0, X: 1, '2': 2 } as Record<string, number>)[label] ?? 3

type OddsMovement = 'up' | 'down'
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

function OddsValue({ odds, movement, selected }: { odds: number; movement?: OddsMovement; selected: boolean }) {
  const Icon = movement === 'up' ? ArrowUp : ArrowDown
  const movementClass = selected ? '' : movement === 'up' ? 'text-primary' : 'text-crash'
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      {movement && <Icon size={12} aria-hidden="true" className={movementClass} />}
      {odds.toFixed(2)}
    </span>
  )
}
const topNavClass = (active: boolean) => `rounded-lg px-3 py-2 text-sm font-bold transition ${active ? 'bg-card text-brand-text' : 'text-muted-foreground hover:bg-card hover:text-foreground'}`
const sideNavClass = (active: boolean) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${active ? 'bg-primary/15 text-brand-text' : 'text-muted-foreground hover:bg-background hover:text-foreground'}`
const quickTileClass = 'flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-primary sm:flex-row sm:justify-start sm:gap-3 sm:text-left'
const quickIconClass = 'grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary'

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

function dayLabel(iso: string) {
  const key = dayKey(iso)
  const today = dayKey(new Date().toISOString())
  const tomorrow = dayKey(new Date(Date.now() + 86_400_000).toISOString())
  const full = new Date(iso).toLocaleDateString('sw-TZ', { timeZone: TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' })
  if (key === today) return `Leo · ${full}`
  if (key === tomorrow) return `Kesho · ${full}`
  return full
}

const STAKE_PRESETS = [1000, 2000, 5000, 10000]

type ActiveTab = 'all' | 'live' | 'betslip'

function parseActiveTab(value: string | null): ActiveTab {
  return value === 'live' || value === 'betslip' ? value : 'all'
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
    <div className="mx-auto w-full max-w-3xl space-y-3 p-4" aria-busy="true">
      <p className="sr-only" role="status">Mechi zinapakia...</p>
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-card" />)}
    </div>
  )
}

function LagobetAppContent({ events: initialEvents, feedStatuses, user, walletBalance, isAdmin, publishedSlip, publishedSlipResult }: ContentProps) {
  const searchParams = useSearchParams()
  const { data: liveScores } = useLiveScores(initialEvents.some((event) => event.status === 'live'))
  const events = useMemo(() => applyLiveScoreOverrides(initialEvents, liveScores), [initialEvents, liveScores])
  const activeTab = parseActiveTab(searchParams.get('tab'))
  function setActiveTab(tab: ActiveTab) {
    window.history.pushState(null, '', tab === 'all' ? '/' : `/?tab=${tab}`)
  }
  const [sportFilter, setSportFilter] = useState<SportKey | 'all'>('all')
  const [selections, setSelections] = useState<Selection[]>([])
  const unavailableSelections = selections.filter((selection) => {
    const current = events.find((event) => event.id === selection.event.id) ?? selection.event
    return isLockedLiveOutcome(current, selection)
  })
  useEffect(() => {
    setBetslipCount(selections.length)
    return () => setBetslipCount(0)
  }, [selections.length])
  const [stake, setStake] = useState('1000')
  const { data: publicSettings } = useSWR<PublicSettings>('/api/settings', fetchPublicSettings, { refreshInterval: 60_000 })
  const betLimits = publicSettings?.bets ?? DEFAULT_BET_LIMITS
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
  const [footballRefreshing, setFootballRefreshing] = useState(false)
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
  const { language, toggleLanguage } = useLanguage()

  const clockNow = liveClock?.now ?? null
  const bettableEvents = useMemo(() => events.filter((event) => {
    if (event.status === 'open' && clockNow !== null && new Date(event.starts_at).getTime() <= clockNow) return false
    const disabled = new Set(event.disabled_market_ids ?? [])
    return (event.odds_markets ?? []).some((market) => !disabled.has(market.market_id))
  }), [events, clockNow])
  const sportEvents = useMemo(() => sportFilter === 'all' ? bettableEvents : bettableEvents.filter((event) => event.sport === sportFilter), [bettableEvents, sportFilter])
  const searchedEvents = useMemo(() => {
    const query = eventSearch.trim().toLocaleLowerCase()
    return query ? sportEvents.filter((event) => `${event.home_team} ${event.away_team} ${event.competition}`.toLocaleLowerCase().includes(query)) : sportEvents
  }, [eventSearch, sportEvents])
  const shownEvents = useMemo(() => {
    const filtered = activeTab === 'live' ? searchedEvents.filter((event) => event.status === 'live') : searchedEvents
    return [...filtered].sort((left, right) => {
      if (left.status !== right.status) return left.status === 'live' ? -1 : 1
      const timeOrder = new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
      if (timeOrder !== 0) return timeOrder
      const competitionOrder = left.competition.localeCompare(right.competition)
      if (competitionOrder !== 0) return competitionOrder
      return left.home_team.localeCompare(right.home_team)
    })
  }, [activeTab, searchedEvents])
  const eventViews = useMemo(() => {
    const sectionKey = (event: EventRow) => event.status === 'live' ? 'live' : dayKey(event.starts_at)
    const sectionCounts = new Map<string, number>()
    for (const event of shownEvents) sectionCounts.set(sectionKey(event), (sectionCounts.get(sectionKey(event)) ?? 0) + 1)
    return shownEvents.map((event, eventIndex) => {
    const kickoffDate = new Date(event.starts_at)
    const previousEvent = shownEvents[eventIndex - 1]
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
      eventIndex,
      kickoff: kickoffDate.toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }),
      kickoffDay: kickoffDate.toLocaleDateString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', weekday: 'short' }),
      kickoffDayMonth: kickoffDate.toLocaleDateString('en-GB', { timeZone: 'Africa/Dar_es_Salaam', day: '2-digit', month: '2-digit' }),
      kickoffTime: kickoffDate.toLocaleTimeString('en-GB', { timeZone: 'Africa/Dar_es_Salaam', hour: '2-digit', minute: '2-digit' }),
      startsSection: !previousEvent || sectionKey(previousEvent) !== sectionKey(event),
      sectionLabel: event.status === 'live' ? 'Mechi zinazoendelea sasa' : dayLabel(event.starts_at),
      sectionCount: sectionCounts.get(sectionKey(event)) ?? 1,
      sportLabel: sports.find((sport) => sport.key === event.sport)?.label ?? 'Mchezo',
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
  const liveTotal = shownEvents.filter((event) => event.status === 'live').length
  const liveUpdateItems: LiveUpdateItem[] = activeTab === 'all'
    ? eventViews.filter(({ event }) => event.status === 'live').slice(0, 6).map(({ event, sportLabel, featuredOutcomes }) => ({
        id: event.id,
        competition: event.competition,
        sportLabel,
        homeTeam: event.home_team,
        awayTeam: event.away_team,
        homeScore: event.home_score ?? null,
        awayScore: event.away_score ?? null,
        minuteLabel: liveMinuteLabel(event, liveClock),
        outcomes: featuredOutcomes.map(({ market, label }) => ({
          key: `${market.market_id}:${market.outcome}`,
          label,
          odds: market.odds,
          locked: isLockedLiveOutcome(event, market),
          selected: selections.some((item) => item.event.id === event.id && item.market_id === market.market_id && item.outcome === market.outcome),
          movement: oddsMovements[oddsKey(event.id, market)],
          onSelect: () => toggleSelection(event, market),
        })),
      }))
    : []

  function notify(message: string) {
    setNotice(message)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 5000)
  }

  function navigateToTab(tab: 'all' | 'live' | 'betslip') {
    setActiveTab(tab)
    window.requestAnimationFrame(() => {
      document.getElementById(tab === 'betslip' ? 'bet-slip' : 'matches')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function goHome() {
    setSportFilter('all')
    setEventSearch('')
    setActiveTab('all')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function showSport(sport: SportKey) {
    setSportFilter(sport)
    navigateToTab('all')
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
        else setStakeError(result.error ?? 'Imeshindikana kuweka dau.')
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
    setActiveTab('betslip')
    notify(loaded.length === shared.length ? 'Mkeka umepakiwa.' : `Mechi ${shared.length - loaded.length} hazipatikani tena, zilizobaki zimepakiwa.`)
    return true
  }

  const loadPendingReuse = useEffectEvent(() => {
    const pending = takePendingSlipReuse()
    if (pending && applySharedSelections(pending)) navigateToTab('betslip')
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

  async function refreshFootballFeed() {
    setFootballRefreshing(true)
    try {
      const response = await fetch('/api/admin/football-refresh', { method: 'POST' })
      const result = await response.json()
      if (!response.ok) {
        notify(result.error ?? 'Imeshindikana kusasisha mechi.')
        return
      }
      notify('Mechi zimesasishwa.')
      router.refresh()
    } catch {
      notify('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setFootballRefreshing(false)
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header id="top" className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/" className="flex items-center gap-2 text-xl font-black tracking-tight" aria-label="Lagobet nyumbani">
              <img src="/images/logo.png" alt="" width={40} height={40} className="size-10 object-contain" />
            </Link>
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Urambazaji wa juu">
              <button type="button" onClick={goHome} aria-pressed={activeTab === 'all' && sportFilter === 'all'} className={topNavClass(activeTab === 'all' && sportFilter === 'all')}>Nyumbani</button>
              <button type="button" onClick={() => showSport('football')} aria-pressed={activeTab === 'all' && sportFilter === 'football'} className={topNavClass(activeTab === 'all' && sportFilter === 'football')}>Soka</button>
              <button type="button" onClick={() => navigateToTab('live')} aria-pressed={activeTab === 'live'} className={topNavClass(activeTab === 'live')}>Live</button>
              <Link href="/aviator" className={topNavClass(false)}>Aviator</Link>
              <Link href="/dice" className={topNavClass(false)}>Dice</Link>
              <Link href="/mines" className={topNavClass(false)}>Mines</Link>
              <Link href="/casino" className={topNavClass(false)}>Kasino</Link> <Link href="/promosheni" className={topNavClass(false)}>Promosheni</Link>
              <Link href={user ? '/account' : '/auth?mode=login'} className={topNavClass(false)}>Dau zangu</Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <AppInstallButton />
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-black text-foreground transition hover:border-primary"
              aria-label={language === 'sw' ? 'Switch website language to English' : 'Badili lugha ya tovuti iwe Kiswahili'}
              title={language === 'sw' ? 'English' : 'Kiswahili'}
            >
              <Languages size={16} aria-hidden="true" />
              {language === 'sw' ? 'EN' : 'SW'}
            </button>
            {user && (
              <>
                <span className="inline-flex min-h-10 shrink-0 items-center rounded-lg bg-card px-3 text-xs font-black tabular-nums text-foreground" aria-label={`Salio: ${walletBalance === null ? 'haijulikani' : money(walletBalance)}`}>
                  {walletBalance === null ? 'TZS —' : money(walletBalance)}
                </span>
                <Link href="/deposit" className="inline-flex min-h-10 shrink-0 items-center rounded-lg bg-primary px-3 text-xs font-black text-primary-foreground hover:brightness-110">Deposit</Link>
              </>
            )}
            {user ? <Link href="/account" className="hidden shrink-0 rounded-lg border border-border px-4 py-2.5 text-sm font-bold hover:border-primary sm:inline-flex">Pochi</Link> : <Link href="/auth?mode=login" className="hidden shrink-0 rounded-lg border border-border px-4 py-2.5 text-sm font-bold hover:border-primary sm:inline-flex">Ingia</Link>}
            <Link href={user ? '/account' : '/auth?mode=signup'} className="hidden rounded-lg bg-primary px-4 py-2.5 text-sm font-black text-primary-foreground hover:brightness-110 sm:inline-flex">{user ? 'Akaunti' : 'Jisajili'}</Link>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto border-t border-border px-4 py-2 md:px-8 lg:hidden" aria-label="Urambazaji mkuu">
          <button type="button" onClick={() => navigateToTab('all')} aria-pressed={activeTab === 'all'} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold transition ${activeTab === 'all' ? 'bg-card text-brand-text' : 'text-muted-foreground hover:bg-card hover:text-foreground'}`}><Trophy size={16} /> Michezo</button>
          <button type="button" onClick={() => navigateToTab('live')} aria-pressed={activeTab === 'live'} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold transition ${activeTab === 'live' ? 'bg-card text-brand-text' : 'text-muted-foreground hover:bg-card hover:text-foreground'}`}><Activity size={16} /> Live {events.some((event) => event.status === 'live') && <span className="size-2 rounded-full bg-primary" />}</button>
          <button type="button" onClick={() => navigateToTab('betslip')} aria-pressed={activeTab === 'betslip'} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold transition ${activeTab === 'betslip' ? 'bg-card text-brand-text' : 'text-muted-foreground hover:bg-card hover:text-foreground'}`}><Ticket size={16} /> Bet slip ({selections.length})</button>
          <Link href="/promosheni" className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-muted-foreground transition hover:bg-card hover:text-foreground"><Gift size={16} /> Promosheni</Link>
  <Link href="/aviator" className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-muted-foreground transition hover:bg-card hover:text-foreground"><Plane size={16} /> Aviator</Link>
          <Link href="/dice" className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-muted-foreground transition hover:bg-card hover:text-foreground"><Dices size={16} /> Dice</Link>
          <Link href="/mines" className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-muted-foreground transition hover:bg-card hover:text-foreground"><Bomb size={16} /> Mines</Link>
          <span className="ml-auto hidden shrink-0 items-center gap-2 pr-2 text-sm text-muted-foreground lg:flex"><ShieldCheck size={16} className="text-primary" /> Cheza kwa uwajibikaji</span>
        </nav>
      </header>

      <main className="mx-auto max-w-[1500px] px-4 pb-24 pt-5 md:px-8 lg:pb-10">
        <div className="grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)_320px] lg:items-start">
          <aside className="hidden lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100vh-6rem)] lg:flex-col lg:gap-4 lg:self-start lg:overflow-y-auto" aria-label="Urambazaji wa pembeni">
            <nav className="flex flex-col gap-1 rounded-xl border border-border bg-card p-2" aria-label="Kurasa kuu">
              <button type="button" onClick={goHome} className={sideNavClass(activeTab === 'all' && sportFilter === 'all')}><House size={16} /> Nyumbani</button>
              <button type="button" onClick={() => showSport('football')} className={sideNavClass(activeTab === 'all' && sportFilter === 'football')}><Trophy size={16} /> Soka</button>
              <button type="button" onClick={() => navigateToTab('live')} className={sideNavClass(activeTab === 'live')}><Activity size={16} /> Live</button>
              <Link href="/aviator" className={sideNavClass(false)}><Plane size={16} /> Aviator</Link>
              <Link href="/dice" className={sideNavClass(false)}><Dices size={16} /> Dice</Link>
              <Link href="/mines" className={sideNavClass(false)}><Bomb size={16} /> Mines</Link>
              <Link href="/casino" className={sideNavClass(false)}><Gamepad2 size={16} /> Kasino</Link> <Link href="/promosheni" className={sideNavClass(false)}><Gift size={16} /> Promosheni</Link>
              <Link href={user ? '/account' : '/auth?mode=login'} className={sideNavClass(false)}><ClipboardList size={16} /> Dau zangu</Link>
              <Link href={user ? '/account' : '/auth?mode=login'} className={sideNavClass(false)}><Wallet size={16} /> Pochi</Link>
            </nav>
            <div className="rounded-xl border border-border bg-card p-3">
              <h2 className="px-3 py-2 text-xs font-black uppercase tracking-widest text-muted-foreground">Michezo</h2>
              <nav className="mt-1 flex flex-col gap-1" aria-label="Michezo yote">
                <button type="button" onClick={() => setSportFilter('all')} aria-pressed={sportFilter === 'all'} className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${sportFilter === 'all' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-background hover:text-foreground'}`}><span>Michezo yote</span><span>{bettableEvents.length}</span></button>
                {sports.map((sport) => {
                  const count = bettableEvents.filter((event) => event.sport === sport.key).length
                  return <button key={sport.key} type="button" onClick={() => setSportFilter(sport.key)} aria-pressed={sportFilter === sport.key} className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${sportFilter === sport.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-background hover:text-foreground'}`}><span>{sport.label}</span><span>{count}</span></button>
                })}
              </nav>
            </div>
          </aside>

          <section id="matches" className={`min-w-0 scroll-mt-32 ${activeTab === 'betslip' ? 'hidden lg:block' : ''}`} aria-labelledby="matches-heading">
          <SportsCarousel />
<JackpotBanner />
        <CasinoGames variant="scroll" />
          <div className="my-4 grid grid-cols-4 gap-2 sm:gap-3" role="group" aria-label="Njia za haraka">
            <button type="button" onClick={() => showSport('football')} className={quickTileClass}>
              <span className={quickIconClass}><Trophy size={20} /></span>
              <span className="flex flex-col"><span className="text-xs font-black sm:text-sm">Soka</span><span className="hidden text-xs text-muted-foreground sm:block">Ligi zote</span></span>
            </button>
            <button type="button" onClick={() => navigateToTab('live')} className={quickTileClass}>
              <span className={quickIconClass}><Activity size={20} /></span>
              <span className="flex flex-col"><span className="text-xs font-black sm:text-sm">Live</span><span className="hidden text-xs text-muted-foreground sm:block">Zinaendelea sasa</span></span>
            </button>
            <Link href="/aviator" className={quickTileClass}>
              <span className={quickIconClass}><Plane size={20} /></span>
              <span className="flex flex-col"><span className="text-xs font-black sm:text-sm">Aviator</span><span className="hidden text-xs text-muted-foreground sm:block">Mchezo wa crash</span></span>
            </Link>
            <Link href={user ? '/account' : '/auth?mode=login'} className={quickTileClass}>
              <span className={quickIconClass}><ClipboardList size={20} /></span>
              <span className="flex flex-col"><span className="text-xs font-black sm:text-sm">Dau zangu</span><span className="hidden text-xs text-muted-foreground sm:block">Fuatilia tiketi</span></span>
            </Link>
          </div>
          <label className="mb-4 flex flex-col gap-2 text-xs font-bold text-muted-foreground">
            Tafuta timu au ligi
            <input type="search" value={eventSearch} onChange={(input) => setEventSearch(input.target.value)} placeholder="Andika jina la timu au ligi" className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground placeholder:text-muted-foreground" />
          </label>
          <div className="mb-5 flex gap-2 overflow-x-auto pb-2 lg:hidden" role="group" aria-label="Chagua mchezo">
            <button onClick={() => setSportFilter('all')} aria-pressed={sportFilter === 'all'} className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-bold ${sportFilter === 'all' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground'}`}>Michezo yote <span className="ml-1 opacity-75">{bettableEvents.length}</span></button>
            {sports.map((sport) => {
              const count = bettableEvents.filter((event) => event.sport === sport.key).length
              return <button key={sport.key} onClick={() => setSportFilter(sport.key)} aria-pressed={sportFilter === sport.key} className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-bold ${sportFilter === sport.key ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground'}`}>{sport.label} <span className="ml-1 opacity-75">{count}</span></button>
            })}
          </div>
          <LiveUpdates items={liveUpdateItems} total={liveTotal} onShowAll={() => navigateToTab('live')} />
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 id="matches-heading" className="text-xl font-black uppercase tracking-wide">{activeTab === 'live' ? sportFilter === 'all' ? 'Mechi za live' : `Mechi za live za ${sports.find((sport) => sport.key === sportFilter)?.label ?? 'mchezo'}` : sportFilter === 'all' ? 'Ratiba za michezo' : `Mechi za ${sports.find((sport) => sport.key === sportFilter)?.label ?? 'mchezo'}`}</h2>
                <span className="rounded-full border border-border bg-card px-3 py-1 text-sm font-bold text-muted-foreground" aria-live="polite">{shownEvents.length} mechi</span>
              </div>
            </div>
            <div className="flex gap-2" role="group" aria-label="Chuja mechi">
              <button onClick={() => setActiveTab('all')} aria-pressed={activeTab === 'all'} className={`rounded-lg px-4 py-2.5 text-sm font-bold ${activeTab === 'all' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground'}`}>Mechi zote <span className="ml-1 opacity-75">{sportEvents.length}</span></button>
              <button onClick={() => setActiveTab('live')} aria-pressed={activeTab === 'live'} className={`rounded-lg px-4 py-2.5 text-sm font-bold ${activeTab === 'live' ? 'bg-secondary text-secondary-foreground' : 'border border-border bg-card text-muted-foreground'}`}>Live <span className="ml-1 opacity-75">{sportEvents.filter((event) => event.status === 'live').length}</span></button>
            </div>
          </div>

          {shownEvents.length === 0 ? (
            <div className="rounded-xl border border-border bg-card px-5 py-10 text-center">
              <CalendarDays size={30} className="mx-auto text-muted-foreground" />
              <h3 className="mt-4 text-lg font-bold">{activeTab === 'live' ? 'Hakuna mechi za live kwa sasa' : activeFeedStatus === 'limited' ? 'Ratiba ya Formula 1 haipatikani kwenye mpango huu' : activeFeedStatus === 'missing_key' ? 'Unganisha The Odds API' : activeFeedStatus === 'unavailable' || (sportFilter === 'all' && allFeedsUnavailable) ? 'Feed haipatikani kwa sasa' : 'Hakuna mechi kwenye ratiba kwa sasa'}</h3>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{sportFilter === 'formula1' && activeFeedStatus === 'limited' ? 'Formula 1 haipatikani kwenye orodha ya michezo inayotolewa na The Odds API kwa sasa.' : activeFeedStatus === 'missing_key' ? 'ODDS_API_KEY haipo. Weka API key ya The Odds API ili kupakia ratiba na odds.' : activeFeedStatus === 'unavailable' || (sportFilter === 'all' && allFeedsUnavailable) ? 'Imeshindikana kupata ratiba kutoka kwa mtoa data. Hakiki ODDS_API_KEY, sports zinazopatikana kwenye mpango wako, na region ya EU, kisha ujaribu tena.' : activeTab === 'live' ? 'Hakuna mechi inayoendelea kwenye mchezo huu kwa sasa.' : 'Hakuna mechi zijazo zilizorudishwa na API katika kipindi hiki. Hatutengenezi ratiba za kubuni.'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {eventViews.map(({ event, eventIndex, kickoff, kickoffDay, kickoffDayMonth, kickoffTime, startsSection, sectionLabel, sectionCount, sportLabel, availableMarkets, marketCount, hasBettingOdds, availableCategories, featuredOutcomes }) => {
                const selectedCategory = marketCategories.find((category) => category.key === marketCategory) ?? marketCategories[0]
                const marketSearch = marketSearches[event.id] ?? ''
                const normalizedMarketSearch = marketSearch.trim().toLocaleLowerCase()
                const visibleMarkets = availableMarkets.filter((market) => {
                  const inCategory = matchesMarketCategory(selectedCategory.key, market)
                  const matchesSearch = !normalizedMarketSearch || `${market.market_name} ${market.outcome}`.toLocaleLowerCase().includes(normalizedMarketSearch)
                  return inCategory && matchesSearch
                })
                const marketGroups = Array.from(visibleMarkets.reduce((groups, market) => {
                  const key = `${market.market_id}:${market.market_name}`
                  groups.set(key, [...(groups.get(key) ?? []), market])
                  return groups
                }, new Map<string, OddsMarket[]>()).entries())
                const isExpanded = expandedEvents.includes(event.id)
                const hasScore = event.home_score != null && event.away_score != null
                const minuteLabel = event.status === 'live' ? liveMinuteLabel(event, liveClock) : null
                return (
                  <div key={event.id}>
                    {startsSection && <h3 className="mb-2 mt-5 flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5 first:mt-0">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-black text-foreground">
                        {event.status === 'live' ? <span className="shrink-0 rounded bg-crash px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-foreground">Live</span> : <CalendarDays size={14} aria-hidden="true" className="shrink-0 text-brand-text" />}
                        <span className="truncate capitalize">{sectionLabel}</span>
                      </span>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-muted-foreground">{sectionCount}<span className="sr-only"> mechi</span></span>
                    </h3>}
                    <article className="overflow-hidden rounded-xl border border-border bg-card">
                      <div className="flex flex-col gap-3 p-3 sm:p-4 md:flex-row md:items-center md:gap-4">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="flex w-14 shrink-0 flex-col items-center text-center leading-tight">
                            {event.status === 'live' ? <span className="inline-flex items-center gap-1 rounded-full bg-crash/15 px-2 py-1 text-xs font-black tabular-nums text-crash"><span className="size-1.5 rounded-full bg-crash motion-safe:animate-pulse" aria-hidden="true" />{minuteLabel}</span> : <>
                              <span className="text-xs text-muted-foreground">{kickoffDay}</span>
                              <span className="text-xs text-muted-foreground">{kickoffDayMonth}</span>
                              <span className="mt-0.5 text-base font-black text-brand-text">{kickoffTime}</span>
                            </>}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-3">
                              <p className="truncate text-sm font-bold">{event.home_team}</p>
                              {hasScore && <span className="text-sm font-black tabular-nums text-primary">{event.home_score}</span>}
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <p className="truncate text-sm font-bold">{event.away_team}</p>
                              {hasScore && <span className="text-sm font-black tabular-nums text-primary">{event.away_score}</span>}
                            </div>
                            <p className="mt-1 truncate text-xs text-muted-foreground">{sportLabel} · {event.competition}</p>
                          </div>
                        </div>
                        <div className="flex items-stretch gap-2 md:w-96 md:shrink-0">
                          {featuredOutcomes.length > 0 ? featuredOutcomes.map(({ market, label }) => {
                            const selected = selections.some((item) => item.event.id === event.id && item.market_id === market.market_id && item.outcome === market.outcome)
                            return <button key={`${market.market_id}:${market.outcome}`} type="button" disabled={isLockedLiveOutcome(event, market)} aria-pressed={selected} aria-label={`${market.outcome}, ${event.home_team} dhidi ya ${event.away_team}, odds ${market.odds.toFixed(2)}`} onClick={() => toggleSelection(event, market)} className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-1 rounded-lg border px-2.5 text-xs transition sm:px-3 ${selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary/60'} disabled:opacity-50`}><span className="truncate">{label}</span><span className={`text-sm font-black ${selected ? 'text-primary-foreground' : 'text-foreground'}`}>{isLockedLiveOutcome(event, market) ? <Lock size={14} aria-hidden="true" /> : <OddsValue odds={market.odds} movement={oddsMovements[oddsKey(event.id, market)]} selected={selected} />}</span></button>
                          }) : <p className="flex min-h-11 flex-1 items-center rounded-lg bg-background px-3 text-xs text-muted-foreground">{hasBettingOdds ? 'Fungua masoko kuona odds' : 'Ratiba tu · odds bado hazijapatikana'}</p>}
                          {hasBettingOdds && <button type="button" aria-expanded={isExpanded} aria-controls={`markets-${event.id}`} aria-label={isExpanded ? 'Funga masoko' : `Masoko yote ${marketCount} ya ${event.home_team} dhidi ya ${event.away_team}`} onClick={() => setExpandedEvents((current) => current.includes(event.id) ? current.filter((id) => id !== event.id) : [...current, event.id])} className={`grid min-h-11 min-w-12 shrink-0 place-items-center rounded-lg border px-2 text-xs font-black transition ${isExpanded ? 'border-brand-text bg-primary text-primary-foreground' : 'border-brand-text/60 bg-background text-brand-text hover:border-brand-text'}`}>{isExpanded ? '−' : `+${marketCount}`}</button>}
                        </div>
                      </div>
                    {hasBettingOdds && isExpanded && (
                      <section id={`markets-${event.id}`} className="border-t border-border bg-background" aria-label={`Masoko ya ${event.home_team} dhidi ya ${event.away_team}`}>
                        <div className="flex min-h-36 flex-col justify-end gap-3 bg-cover bg-center px-4 py-4 sm:px-5" style={{ backgroundImage: "linear-gradient(0deg, rgba(10,16,32,.98), rgba(10,16,32,.38)), url('/images/football-night.webp')" }}>
                          <div className="flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-wider text-foreground/80"><span>{event.competition}</span><span>{event.status === 'live' ? 'Live' : 'Inakuja'}</span></div>
                          <div className="flex items-center justify-between gap-3"><span className="min-w-0 flex-1 text-right text-sm font-black sm:text-lg">{event.home_team}</span><span className="text-2xl font-black text-primary">VS</span><span className="min-w-0 flex-1 text-sm font-black sm:text-lg">{event.away_team}</span></div>
                          <div className="flex items-center justify-center gap-2 text-xs text-foreground/75"><Clock3 size={14} /> {event.status === 'live' ? (minuteLabel && minuteLabel !== 'LIVE' ? `Dakika ${minuteLabel}` : 'Mechi inaendelea') : `Mwanzo ${kickoff}`}</div>
                          <p className="text-center text-[11px] font-semibold text-muted-foreground">{marketCount} masoko · {availableMarkets.length} machaguo ya odds</p>
                        </div>
                        <label className="flex flex-col gap-2 px-4 pt-4 text-xs font-bold text-muted-foreground sm:px-5">
                          Tafuta soko au matokeo
                          <input type="search" value={marketSearch} onChange={(input) => setMarketSearches((current) => ({ ...current, [event.id]: input.target.value }))} placeholder="Mf. Over/Under, Double Chance…" className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground placeholder:text-muted-foreground" />
                        </label>
                        <div className="mb-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:px-5" role="group" aria-label="Aina za masoko">
                          {availableCategories.map((category) => {
                            const count = category.key === 'all' ? availableMarkets.length : availableMarkets.filter((market) => matchesMarketCategory(category.key, market)).length
                            return <button key={category.key} onClick={() => setMarketCategory(category.key)} aria-pressed={marketCategory === category.key} className={`min-h-10 shrink-0 rounded-full px-4 text-xs font-black ${marketCategory === category.key ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground'}`}>{category.label} <span className="ml-1 opacity-75">{count}</span></button>
                          })}
                        </div>
                        {marketGroups.length === 0 ? <p className="py-5 text-center text-sm text-muted-foreground">Hakuna masoko katika kundi hili kwa sasa.</p> : <div className="space-y-3">
                          {marketGroups.map(([groupKey, markets]) => <div key={groupKey} className="rounded-lg border border-border bg-card p-3 sm:p-4">
                            <h4 className="mb-3 text-sm font-black">{markets[0].market_name}</h4>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                              {markets.map((market) => {
                                const selected = selections.some((item) => item.event.id === event.id && item.market_id === market.market_id && item.outcome === market.outcome)
                                return <button key={`${market.market_id}:${market.outcome}`} disabled={isLockedLiveOutcome(event, market)} aria-label={`${market.market_name}: ${market.outcome}, odds ${market.odds.toFixed(2)}`} aria-pressed={selected} onClick={() => toggleSelection(event, market)} className={`flex min-h-12 items-center justify-between gap-3 rounded-lg border px-3 text-sm transition ${selected ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'} disabled:cursor-not-allowed disabled:opacity-50`}><span className="text-left">{market.outcome}</span><span className="font-black text-foreground">{isLockedLiveOutcome(event, market) ? <Lock size={14} aria-hidden="true" /> : <OddsValue odds={market.odds} movement={oddsMovements[oddsKey(event.id, market)]} selected={selected} />}</span></button>
                              })}
                            </div>
                          </div>)}
                        </div>}
                      </section>
                    )}
                    </article>
                    {eventIndex === 5 && activeTab === 'all' && (
                      <Link href="/aviator" className="mt-3 flex min-h-40 flex-col justify-center gap-2 overflow-hidden rounded-xl border border-border bg-cover bg-center p-5 transition hover:border-primary sm:p-6" style={{ backgroundImage: "linear-gradient(90deg, rgba(10,16,32,.96), rgba(10,16,32,.6) 55%, rgba(10,16,32,.1)), url('/images/aviator-banner.webp')" }}>
                        <span className="text-xs font-black uppercase tracking-widest text-primary">Mchezo wa papo hapo · Pesa halisi</span>
                        <span className="text-3xl font-black italic tracking-tight">AVIATOR</span>
                        <span className="max-w-xs text-sm leading-relaxed text-foreground/80">Tazama kizidisho kikipanda. Toa kabla ndege haijaondoka.</span>
                        <span className="mt-1 inline-flex min-h-10 w-fit items-center rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground">Cheza sasa</span>
                      </Link>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          </section>

          <aside id="bet-slip" className={`scroll-mt-32 overflow-hidden rounded-xl border border-border bg-card lg:sticky lg:top-20 lg:self-start ${activeTab === 'betslip' ? 'block' : 'hidden lg:block'}`} aria-label="Bet slip">
          <div className="flex items-center justify-between bg-primary px-4 py-4 text-primary-foreground sm:px-5">
            <div className="flex items-center gap-2 text-lg font-black uppercase tracking-wide">Bet slip <span className="grid size-6 place-items-center rounded-full bg-primary-foreground text-sm text-primary">{selections.length}</span></div>
            <button onClick={() => { requestKey.current = null; setSelections([]) }} disabled={!selections.length} className="text-sm font-semibold text-primary-foreground/80 underline underline-offset-4 disabled:opacity-50">Clear all</button>
          </div>
          <div className="p-4 sm:p-5">
            {publishedSlip && publishedSlip.length > 0 && <div className="mb-5 rounded-xl border border-primary/40 bg-background p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Mkeka wa admin</p>
              <p className="mt-1 text-sm text-muted-foreground">Mechi {publishedSlip.length} zimechapishwa na admin.</p>
              <p className="mt-2 text-sm font-black text-foreground">{slipResultLabels[publishedSlipResult]}</p>
              <button type="button" onClick={() => applySharedSelections(publishedSlip)} disabled={bookingBusy} className="mt-3 min-h-11 w-full rounded-lg border border-primary px-4 text-sm font-black text-primary transition hover:bg-primary/10 disabled:opacity-60">Pakia mkeka wa admin</button>
            </div>}
            {isAdmin && <div className="mb-5 grid gap-2">
              <button type="button" onClick={refreshFootballFeed} disabled={footballRefreshing} className="min-h-11 w-full rounded-lg border border-border px-4 text-sm font-bold text-foreground transition hover:bg-card disabled:opacity-60">{footballRefreshing ? 'Inasasisha mechi…' : 'Sasisha mechi za leo'}</button>
              <button type="button" onClick={publishSlip} disabled={bookingBusy || selections.length === 0} className="min-h-11 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110 disabled:opacity-60">Chapisha mkeka kwa watumiaji</button>
              {publishedSlip && <div className="grid grid-cols-3 gap-2">
                {(['pending', 'won', 'lost'] as const).map((result) => <button key={result} type="button" aria-pressed={publishedSlipResult === result} onClick={() => setPublishedSlipResult(result)} disabled={bookingBusy} className={`min-h-11 rounded-lg border px-2 text-sm font-bold transition disabled:opacity-60 ${publishedSlipResult === result ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground hover:bg-card'}`}>{result === 'pending' ? 'Pending' : result === 'won' ? 'Won' : 'Lost'}</button>)}
              </div>}
              {publishedSlip && <div className="grid gap-2 rounded-lg border border-border bg-background p-3">
                <label htmlFor="settle-phone" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Suluhisha dau za mtumiaji</label>
                <input id="settle-phone" type="tel" inputMode="tel" autoComplete="off" value={settlePhone} onChange={(event) => setSettlePhone(event.target.value)} placeholder="Mf. 0712345678" className="min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground" />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => settleSlipForPhone('won')} disabled={bookingBusy || !settlePhone.trim()} className="min-h-11 rounded-lg bg-primary px-3 text-sm font-black text-primary-foreground transition hover:brightness-110 disabled:opacity-60">Mshinde</button>
                  <button type="button" onClick={() => settleSlipForPhone('lost')} disabled={bookingBusy || !settlePhone.trim()} className="min-h-11 rounded-lg border border-border px-3 text-sm font-bold text-foreground transition hover:bg-card disabled:opacity-60">Ashindwe</button>
                </div>
              </div>}
              {publishedSlip && <button type="button" onClick={unpublishSlip} disabled={bookingBusy} className="min-h-11 w-full rounded-lg border border-border px-4 text-sm font-bold text-foreground transition hover:bg-card disabled:opacity-60">Ondoa mkeka uliochapishwa</button>}
            </div>}
            <form onSubmit={submitBookingCode} className="mb-5 rounded-xl border border-border bg-background p-3">
              <label htmlFor="booking-code" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Booking Code</label>
              <input id="booking-code" type="text" autoComplete="off" autoCapitalize="characters" maxLength={12} value={bookingCodeInput} onChange={(event) => setBookingCodeInput(event.target.value.toUpperCase())} placeholder="Weka booking code" className="mt-2 min-h-12 w-full rounded-lg border border-border bg-card px-3 text-sm font-bold uppercase tracking-wider text-foreground placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground" />
              <button type="submit" disabled={bookingBusy} className="mt-3 min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black uppercase text-primary-foreground transition hover:brightness-110 disabled:opacity-60">{bookingBusy ? 'Inapakia…' : 'Load betslip'}</button>
            </form>
            {selections.length === 0 ? <div className="flex flex-col items-center gap-2 py-6 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-primary/15 text-primary"><Ticket size={22} /></span>
              <p className="text-base font-bold">Your betslip is empty</p>
              <p className="max-w-56 text-sm leading-relaxed text-muted-foreground">Tap any odds to add a selection. Combine several for a multibet.</p>
            </div> : <div className="space-y-3">
              {selections.map((selection) => {
                const { event, market_name, outcome, odds } = selection
                const unavailable = unavailableSelections.includes(selection)
                return <div key={event.id} className={`flex items-stretch overflow-hidden rounded-lg border bg-background ${unavailable ? 'border-crash' : 'border-transparent'}`}>
                  <button type="button" aria-label={`Ondoa dau la ${event.home_team} dhidi ya ${event.away_team}`} onClick={() => { requestKey.current = null; setSelections((items) => items.filter((item) => item.event.id !== event.id)) }} className={`grid w-11 shrink-0 place-items-center transition ${unavailable ? 'bg-crash text-foreground hover:brightness-110' : 'text-muted-foreground hover:bg-card hover:text-foreground'}`}><X size={18} /></button>
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      {event.status === 'live' && <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-black tabular-nums">
                        <span className="rounded bg-crash px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-foreground">Live</span>
                        <span className="text-crash">{liveMinuteLabel(event, liveClock)}</span>
                        {event.home_score != null && event.away_score != null && <span className="text-crash">{event.home_score} - {event.away_score}</span>}
                      </div>}
                      <p className="text-sm font-bold">{event.home_team} dhidi ya {event.away_team}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{market_name}: {outcome} · <span className="font-bold text-primary">@ {odds.toFixed(2)}</span></p>
                    </div>
                    {unavailable && <span className="shrink-0 rounded-md bg-crash px-2 py-1 text-xs font-black text-foreground">Unavailable</span>}
                  </div>
                </div>
              })}
            </div>}
            {unavailableSelections.length > 0 && <div role="alert" className="mt-4 rounded-lg border border-crash/40 bg-crash/10 p-3 text-sm font-semibold leading-relaxed text-crash">
              <p>Some legs are no longer available. Remove them to place your bet:</p>
              <ul className="mt-1 list-inside list-disc">{unavailableSelections.map(({ event }) => <li key={event.id}>{event.home_team} dhidi ya {event.away_team}</li>)}</ul>
            </div>}
            {selections.length > 0 && <div className="mt-4 flex flex-col gap-2">
              {currentSharedCode ? <div className="flex flex-col gap-2 rounded-lg border border-dashed border-primary/60 bg-background p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Your booking code</p>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xl font-black tracking-widest text-primary">{currentSharedCode}</span>
                  <button type="button" onClick={() => copySharedCode(currentSharedCode)} className="min-h-10 rounded-lg border border-border px-3 text-xs font-bold transition hover:border-primary">Copy</button>
                </div>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Mkeka wangu wa Lagobet: ${currentSharedCode}. Ingiza code hii kwenye bet slip kupata mechi zilezile.`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-secondary px-3 text-xs font-black text-secondary-foreground transition hover:brightness-110">Share on WhatsApp</a>
              </div> : <button type="button" onClick={createBookingCode} disabled={bookingBusy} className="min-h-11 w-full rounded-lg border border-primary px-4 text-sm font-black uppercase text-primary transition hover:bg-primary/10 disabled:opacity-60">{bookingBusy ? 'Inatengenezwa…' : 'Share / Book bet'}</button>}
            </div>}
            <div className="mt-5 grid gap-4">
              <div>
                <label htmlFor="stake" className="text-sm font-semibold text-muted-foreground">Stake amount (TZS)</label>
                <input id="stake" inputMode="numeric" type="number" min={betLimits.min_tzs} max={betLimits.max_tzs} step="1" aria-describedby="stake-limits stake-error" aria-invalid={Boolean(stakeError)} value={stake} onChange={(event) => { requestKey.current = null; setStakeError(''); setStake(event.target.value) }} className="mt-2 min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm font-bold" />
                <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-label="Kiasi cha haraka">
                  {STAKE_PRESETS.filter((value) => value >= betLimits.min_tzs && value <= betLimits.max_tzs).map((value) => <button key={value} type="button" aria-pressed={Number(stake) === value} onClick={() => { requestKey.current = null; setStakeError(''); setStake(String(value)) }} className={`min-h-10 rounded-lg border text-xs font-bold tabular-nums transition ${Number(stake) === value ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-background text-foreground hover:border-primary/60'}`}>{value.toLocaleString('en-US')}</button>)}
                </div>
                <p id="stake-limits" className="mt-1.5 text-xs text-muted-foreground">Min stake {money(betLimits.min_tzs)} · Max stake {money(betLimits.max_tzs)}</p>
                {stakeError && <p id="stake-error" role="alert" className="mt-2 rounded-lg border border-crash/40 bg-crash/10 p-2.5 text-sm font-semibold leading-relaxed text-crash">{stakeError}</p>}
              </div>
              <div className="flex flex-col justify-center gap-2 rounded-lg bg-background p-3 text-sm">
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Total odds</span><span className="font-bold">{selections.length ? totalOdds.toFixed(2) : '—'}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Potential winnings</span><span className="font-bold">{selections.length ? money(netWinnings) : '—'}</span></div>
                {winBonus > 0 && <div className="flex justify-between gap-3"><span className="text-muted-foreground">Win bonus {WIN_BONUS_RATE * 100}%</span><span className="font-bold text-primary">{money(winBonus)}</span></div>}
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Withholding tax {WITHHOLDING_TAX_RATE * 100}%</span><span className="font-bold">-{money(withholdingTax)}</span></div>
                <div className="flex justify-between gap-3 border-t border-border pt-2"><span className="font-bold">Payout</span><span className="font-black text-primary">{selections.length ? money(payoutAfterTax) : '—'}</span></div>
              </div>
            </div>
            {user && <p className="mt-3 text-sm text-muted-foreground">Wallet balance: {walletBalance === null ? 'TZS —' : money(walletBalance)}</p>}
            <button onClick={placeBet} disabled={busy || !selections.length || unavailableSelections.length > 0} className="mt-4 min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? 'Inatumwa…' : user ? 'Place bet' : 'Sign in to bet'}
            </button>
            <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-primary" /> This service is for people aged 18 and over. Please gamble responsibly.</p>
          </div>
          </aside>
        </div>
      </main>

      {activeTab !== 'betslip' && <footer className="border-t border-border bg-card/70">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 md:px-8 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2 text-lg font-black tracking-tight" aria-label="Lagobet nyumbani">
              <img src="/images/logo.png" alt="" width={36} height={36} className="size-9 object-contain" />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">Ratiba na odds halisi zinazoonyeshwa kulingana na data inayopatikana. Hakuna matokeo au ushindi wa kubuni.</p>
          </div>
          <div>
            <h2 className="text-sm font-black">Mechi</h2>
            <div className="mt-3 flex flex-col items-start gap-2 text-sm text-muted-foreground">
              <button type="button" onClick={() => navigateToTab('all')} className="hover:text-foreground">Mechi zote</button>
              <button type="button" onClick={() => navigateToTab('live')} className="hover:text-foreground">Mechi za live</button>
              <button type="button" onClick={() => navigateToTab('betslip')} className="hover:text-foreground">Bet slip</button>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-black">Akaunti</h2>
            <div className="mt-3 flex flex-col items-start gap-2 text-sm text-muted-foreground">
              <Link href={user ? '/account' : '/auth?mode=login'} className="hover:text-foreground">{user ? 'Pochi na akaunti' : 'Ingia'}</Link>
              {!user && <Link href="/auth?mode=signup" className="hover:text-foreground">Fungua akaunti</Link>}
              <Link href="/account" className="hover:text-foreground">Msaada wa akaunti</Link>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background p-4">
            <p className="flex items-center gap-2 text-sm font-black"><ShieldCheck size={17} className="text-primary" /> Cheza kwa uwajibikaji</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Huduma hii ni ya watu wenye miaka 18 na zaidi. Weka mipaka na usicheze kwa fedha unazohitaji kwa matumizi muhimu.</p>
            <p className="mt-3 text-sm font-bold text-primary">18+ · Beti kwa kiasi</p>
          </div>
          <div className="flex flex-col gap-2 border-t border-border pt-5 text-sm text-muted-foreground sm:col-span-2 lg:col-span-4 lg:flex-row lg:items-center lg:justify-between">
            <span>© {new Date().getFullYear()} Lagobet. Haki zote zimehifadhiwa.</span>
            <span className="flex items-center gap-2"><CircleHelp size={16} /> Odds na ratiba hutegemea upatikanaji wa provider.</span>
          </div>
        </div>
      </footer>}
      <Toast message={notice} />
      {placedTicket && <BetPlacedDialog ticket={placedTicket.ticket} bookingCode={placedTicket.code} shareBusy={bookingBusy} onShare={shareTicket} onClose={() => setPlacedTicket(null)} />}
      <BetResultWatcher enabled={Boolean(user)} />
    </div>
  )
}
