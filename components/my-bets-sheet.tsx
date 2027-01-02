'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, CircleHelp, EyeOff, Flag, Headset, Home, Megaphone, Share2, Sparkles, Trophy, WalletCards, X } from 'lucide-react'
import BetCashout from '@/components/bet-cashout'
import { useLiveScores } from '@/components/use-live-scores'
import { requestSlipReuse, type ReuseSelection } from '@/lib/reuse-slip'
import { formatMoney } from '@/lib/wallet'

type SelectionResult = 'pending' | 'won' | 'lost' | 'void'

type HistorySelection = {
  eventId: string
  marketId: number | null
  match: string
  competition: string
  startsAt: string | null
  marketName: string
  outcome: string
  odds: number
  result: SelectionResult
  score: string | null
}

type HistoryBet = {
  id: string
  stake_tzs: number | string
  total_odds: number | string
  possible_payout_tzs: number | string
  status: string
  created_at: string
  cashed_out_at: string | null
  cashout_tzs: number | string | null
  selections: HistorySelection[]
}

type BetTab = 'open' | 'settled'
type OpenBetFilter = 'all' | 'cashout' | 'live'
type BetState = 'pending' | 'won' | 'lost' | 'cashout' | 'void'

const betTabs: { value: BetTab; label: string; emptyMessage: string }[] = [
  { value: 'open', label: 'Open Bets', emptyMessage: 'Huna dau zilizo wazi kwa sasa.' },
  { value: 'settled', label: 'Bet History', emptyMessage: 'Bado hakuna dau zilizomalizika.' },
]

const betStateBadge: Record<BetState, { label: string; className: string }> = {
  pending: { label: 'Inasubiri', className: 'border border-ticket-ink/15 bg-ticket-paper text-ticket-ink/65' },
  won: { label: 'Imeshinda', className: 'bg-up/15 text-up ring-1 ring-up' },
  lost: { label: 'Imepoteza', className: 'bg-crash text-on-media' },
  cashout: { label: 'Cash out', className: 'bg-up text-on-media' },
  void: { label: 'Imefutwa', className: 'border border-ticket-ink/15 bg-ticket-paper text-ticket-ink/65' },
}

const resultStyles: Record<SelectionResult, { label: string; dot: string; text: string; pill: string }> = {
  pending: { label: 'Inasubiri', dot: 'bg-muted-foreground', text: 'text-foreground', pill: 'border-border' },
  won: { label: 'Imeshinda', dot: 'bg-up', text: 'text-up', pill: 'border-up' },
  lost: { label: 'Imepoteza', dot: 'bg-crash', text: 'text-crash', pill: 'border-crash' },
  void: { label: 'Imefutwa', dot: 'border border-muted-foreground bg-transparent', text: 'text-muted-foreground', pill: 'border-border' },
}

async function fetchBetHistory(url: string): Promise<{ bets: HistoryBet[]; balanceTzs: number | null }> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error ?? 'Dau hazikupatikana kwa sasa.')
  return body
}

type CashoutQuotes = { quotes: Record<string, { available: boolean; amountTzs: number | null } | null> }

async function fetchCashoutQuotes(url: string): Promise<CashoutQuotes> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error ?? 'Cashout quotes hazipatikani kwa sasa.')
  return body
}

function isOpenBet(bet: HistoryBet) {
  return bet.status === 'placed' && !bet.cashed_out_at
}

function betState(bet: HistoryBet): BetState {
  if (bet.cashed_out_at) return 'cashout'
  if (bet.status === 'won' || bet.status === 'lost' || bet.status === 'void') return bet.status
  return 'pending'
}

function selectionResult(bet: HistoryBet, selection: HistorySelection): SelectionResult {
  if (bet.status === 'won' && !bet.cashed_out_at) return 'won'
  if (selection.result && selection.result !== 'pending') return selection.result
  return 'pending'
}

function reusableSelections(bet: HistoryBet): ReuseSelection[] {
  return bet.selections.flatMap((selection) =>
    selection.marketId === null ? [] : [{ event_id: selection.eventId, market_id: selection.marketId, outcome: selection.outcome }],
  )
}

function betTypeLabel(bet: HistoryBet) {
  return bet.selections.length > 1 ? 'Multibet' : 'Single Bet'
}

const betDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Dar_es_Salaam',
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

function formatBetDateTime(iso: string) {
  const parts = betDateTimeFormatter.formatToParts(new Date(iso))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')}/${part('month')}/${part('year')} at ${part('hour')}:${part('minute')} ${part('dayPeriod').toLowerCase()}`
}

function shortBetId(id: string) {
  return id.replace(/-/g, '').slice(0, 10).toUpperCase()
}

function payoutAmount(bet: HistoryBet) {
  if (bet.cashed_out_at) return bet.cashout_tzs ?? 0
  if (bet.status === 'lost') return 0
  return bet.possible_payout_tzs
}

function payoutProfit(bet: HistoryBet) {
  return Math.max(0, Number(bet.possible_payout_tzs) - Number(bet.stake_tzs))
}

function ticketMoney(value: number | string) {
  return Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function ticketDateTime(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Dar_es_Salaam',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

function SummaryRow({ label, value, emphasize = false, dark = false }: { label: string; value: string; emphasize?: boolean; dark?: boolean }) {
  const ink = dark ? 'text-on-media' : 'text-ticket-ink'
  const muted = dark ? 'text-on-media/65' : 'text-ticket-ink/65'
  return (
    <div className={`flex items-center justify-between gap-3 border-t py-3.5 ${dark ? 'border-on-media/15' : 'border-ticket-ink/10'}`}>
      <dt className={`text-sm ${emphasize ? `font-bold ${ink}` : muted}`}>{label}</dt>
      <dd className={`tabular-nums ${ink} ${emphasize ? 'text-lg font-black' : 'text-base font-bold'}`}>{value}</dd>
    </div>
  )
}

function StateBadge({ bet }: { bet: HistoryBet }) {
  const badge = betStateBadge[betState(bet)]
  return <span className={`rounded-md px-2 py-0.5 text-xs font-black ${badge.className}`}>{badge.label}</span>
}

function StatCell({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-3 first:pl-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`text-sm font-black tabular-nums ${className}`}>{value}</dd>
    </div>
  )
}

function BetCard({ bet, onOpen, quoteAmount }: { bet: HistoryBet; onOpen: () => void; quoteAmount?: number }) {
  const state = betState(bet)
  const resultStat =
    quoteAmount !== undefined
      ? { label: 'Cashout quote', value: formatMoney(quoteAmount), className: 'text-up' }
      : state === 'lost'
        ? { label: 'Umepoteza', value: formatMoney(bet.stake_tzs), className: 'text-crash' }
        : {
            label: state === 'cashout' ? 'Umelipwa' : state === 'won' ? 'Umeshinda' : 'Malipo',
            value: formatMoney(payoutAmount(bet)),
            className: state === 'won' ? 'text-up' : state === 'cashout' ? 'text-primary' : '',
          }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-3 rounded-xl border border-ticket-ink/10 bg-ticket-paper p-4 text-left text-ticket-ink shadow-sm transition hover:border-up/50"
    >
      <div className="flex w-full items-center justify-between gap-3">
        <span className="text-base font-black">{betTypeLabel(bet)}</span>
        <StateBadge bet={bet} />
      </div>
      <dl className="grid grid-cols-3 divide-x divide-border">
        <StatCell label="Stake" value={formatMoney(bet.stake_tzs)} />
        <StatCell label="Odds" value={Number(bet.total_odds).toFixed(2)} />
        <StatCell label={resultStat.label} value={resultStat.value} className={resultStat.className} />
      </dl>
      <div className="flex w-full items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="tabular-nums">{formatBetDateTime(bet.created_at)}</span>
        <span className="flex items-center gap-2">
          <span className="rounded-md bg-primary/15 px-2 py-1 text-xs font-black tabular-nums text-primary">{shortBetId(bet.id)}</span>
          <ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" />
        </span>
      </div>
    </button>
  )
}

function gameNumber(eventId: string, fallback: string) {
  const hex = (eventId || fallback).replace(/[^0-9a-f]/gi, '').slice(0, 8)
  if (!hex) return fallback
  return String(parseInt(hex, 16) % 100000).padStart(5, '0')
}

function splitMatch(match: string) {
  const parts = match.split(/\s+(?:vs?\.?|-)\s+/i)
  return parts.length === 2 ? parts : null
}

function formatScore(score: string) {
  return score.replace(/\s*[-–]\s*/, ':')
}

function LegStatusIcon({ result, isOneUp }: { result: SelectionResult; isOneUp: boolean }) {
  const label = resultStyles[result].label
  if (result === 'won' && isOneUp) {
    return <span role="img" aria-label={label} className="grid size-9 place-items-center rounded-full bg-up text-[11px] font-black italic text-on-media">1UP</span>
  }
  if (result === 'won') {
    return <span role="img" aria-label={label} className="grid size-9 place-items-center rounded-full bg-up text-on-media"><Check aria-hidden="true" size={22} strokeWidth={3} /></span>
  }
  if (result === 'lost') {
    return <span role="img" aria-label={label} className="grid size-9 place-items-center rounded-full bg-crash text-on-media"><X aria-hidden="true" size={22} strokeWidth={3} /></span>
  }
  return <span role="img" aria-label={label} className={`size-4 rounded-full ${resultStyles[result].dot}`} />
}

function BetDetail({
  bet,
  onBack,
  onHome,
  onTransactions,
  onReuse,
}: {
  bet: HistoryBet
  onBack: () => void
  onHome: () => void
  onTransactions: () => void
  onReuse: (selections: ReuseSelection[]) => void
}) {
  const reusable = reusableSelections(bet)
  const state = betState(bet)
  const { data: liveScores } = useLiveScores(state === 'pending')
  const liveEvents = new Map((liveScores?.events ?? []).map((event) => [event.id, event]))
  const [shareMessage, setShareMessage] = useState('')
  const resultLabel = state === 'won' ? 'Won' : state === 'lost' ? 'Lost' : state === 'cashout' ? 'Cashed Out' : state === 'void' ? 'Void' : 'Running'
  const resultClass = state === 'won' || state === 'cashout' ? 'text-up' : state === 'lost' ? 'text-crash' : 'text-on-media/70'
  const returnClass = state === 'won' || state === 'cashout' ? 'text-up' : 'text-on-media'
  const verifyCode = `TZ${bet.id.replace(/-/g, '').slice(0, 16).toUpperCase()}`

  async function showOff() {
    const selectionText = bet.selections.map((selection) => `${selection.match}: ${selection.outcome} @ ${selection.odds.toFixed(2)}`).join('\n')
    const text = `Lagobet ticket ${shortBetId(bet.id)}\n${selectionText}\nReturn: ${ticketMoney(payoutAmount(bet))}`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Ticket Details', text })
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setShareMessage('Ticket details copied.')
      } else {
        setShareMessage('Sharing is not available on this device.')
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setShareMessage('Could not share the ticket.')
    }
  }

  return (
    <div className="w-full bg-ticket-paper">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-crash px-3 py-3 text-on-media">
        <button type="button" onClick={onBack} aria-label="Back to tickets" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-on-media/10">
          <ArrowLeft aria-hidden="true" size={24} />
        </button>
        <h3 className="min-w-0 flex-1 truncate text-2xl font-medium">Ticket Details</h3>
        <button type="button" onClick={onTransactions} aria-label="Transaction history" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-on-media/10">
          <Headset aria-hidden="true" size={24} />
        </button>
        <button type="button" onClick={onHome} aria-label="Go home" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-on-media/10">
          <Home aria-hidden="true" size={24} fill="currentColor" />
        </button>
      </header>

      <section className="bg-ticket-summary px-4 pb-4 pt-3 text-on-media">
        <div className="flex items-center justify-between gap-3 text-sm text-on-media/60">
          <span>Ticket ID: {shortBetId(bet.id)}</span>
          <time dateTime={bet.created_at} className="tabular-nums">{ticketDateTime(bet.created_at)}</time>
        </div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <h4 className="text-xl font-medium">{bet.selections.length > 1 ? 'Multiple' : 'Single'}</h4>
          <span className={`inline-flex items-center gap-1 text-xl ${resultClass}`}>
            {state === 'won' && <Trophy aria-hidden="true" size={14} fill="currentColor" />}
            {resultLabel}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 border-b border-on-media/15 pb-3">
          <span className="text-base text-on-media/60">{state === 'pending' ? 'Potential Return' : 'Total Return'}</span>
          <span className={`text-3xl font-bold leading-none tabular-nums ${returnClass}`}>{ticketMoney(payoutAmount(bet))}</span>
        </div>
        <dl className="flex flex-col gap-2 border-b border-on-media/15 py-3 text-base">
          <div className="flex items-center justify-between gap-3"><dt className="text-on-media/60">Total Stake</dt><dd className="tabular-nums">{ticketMoney(bet.stake_tzs)}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-on-media/60">Total Odds</dt><dd className="tabular-nums">{Number(bet.total_odds).toFixed(2)}</dd></div>
          {state !== 'lost' && <div className="flex items-center justify-between gap-3"><dt className="text-on-media/60">Potential Win</dt><dd className="tabular-nums">{ticketMoney(payoutProfit(bet))}</dd></div>}
        </dl>
        {isOpenBet(bet) && (
          <div className="border-b border-on-media/15 py-3">
            <BetCashout betId={bet.id} />
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={showOff} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm bg-brand-gold px-3 text-lg font-bold text-ticket-ink transition hover:opacity-90">
            <Megaphone aria-hidden="true" size={20} />
            Show Off
          </button>
          <button
            type="button"
            onClick={() => onReuse(reusable)}
            disabled={reusable.length === 0}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm bg-up px-3 text-lg font-bold text-on-media transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles aria-hidden="true" size={20} />
            Remix Bet
          </button>
        </div>
        {shareMessage && <p role="status" className="mt-2 text-center text-xs text-on-media/70">{shareMessage}</p>}
      </section>
      <p className="bg-ticket-summary/90 px-4 py-2.5 text-center text-base text-on-media/70">
        Verify Code: <span className="ml-1 font-medium tracking-wide text-up">{verifyCode}</span>
      </p>

      <ul className="text-ticket-ink">
        {bet.selections.map((selection, index) => {
          const result = selectionResult(bet, selection)
          const liveEvent = selection.eventId ? liveEvents.get(selection.eventId) : undefined
          const isOneUp = /1UP/i.test(selection.marketName)
          const teams = splitMatch(selection.match)
          const liveScore = liveEvent && liveEvent.home_score != null && liveEvent.away_score != null ? `${liveEvent.home_score}:${liveEvent.away_score}` : null
          const score = liveScore ?? (selection.score ? formatScore(selection.score) : null)
          const boxClass = result === 'won' ? 'bg-up/15' : result === 'lost' ? 'bg-crash/10' : 'bg-ticket-ink/5'
          return (
            <li key={`${bet.id}-${index}`} className="grid grid-cols-[3.5rem_1fr] items-center border-b border-ticket-ink/10 py-5 pr-2">
              <div className="flex justify-center">
                <LegStatusIcon result={result} isOneUp={isOneUp && result === 'won'} />
              </div>
              <div className="min-w-0">
                <p className="text-sm text-ticket-ink/50 tabular-nums">
                  Game ID: {gameNumber(selection.eventId, shortBetId(bet.id))}
                  {selection.startsAt && <> | <time dateTime={selection.startsAt}>{ticketDateTime(selection.startsAt)}</time></>}
                </p>
                <h4 className="mt-2 text-base">
                  {teams ? <>{teams[0]} <span className="text-ticket-ink/40">v</span> {teams[1]}</> : selection.match}
                </h4>
                <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-ticket-ink/50">{result === 'pending' ? 'Live Score:' : 'FT Score:'}</span>
                  <span className="text-base font-medium tabular-nums">{score ?? '-:-'}</span>
                  {liveEvent?.minute != null && <span className="text-xs font-bold text-up">{liveEvent.minute}&apos;</span>}
                  <span aria-hidden="true" className="text-ticket-ink/40">|</span>
                  <span className="inline-flex items-center gap-1 text-up"><Flag aria-hidden="true" size={14} />Match Tracker</span>
                </p>
                <div className={`relative mt-2 overflow-hidden px-3 py-2 ${boxClass}`}>
                  {result === 'won' && (isOneUp
                    ? <span aria-hidden="true" className="absolute right-4 top-1/2 grid size-16 -translate-y-1/2 place-items-center rounded-full bg-up/10 text-xl font-black italic text-up/20">1UP</span>
                    : <Trophy aria-hidden="true" size={64} className="absolute right-4 top-1/2 -translate-y-1/2 text-up/15" fill="currentColor" />)}
                  <dl className="relative grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-base">
                    <dt className="text-right text-ticket-ink/50">Pick:</dt>
                    <dd className="flex items-center gap-2">
                      {selection.outcome} @{selection.odds.toFixed(2)}
                      {result === 'won' && <Check aria-hidden="true" size={18} className="text-up" />}
                      {result === 'lost' && <X aria-hidden="true" size={18} className="text-crash" />}
                    </dd>
                    <dt className="text-right text-ticket-ink/50">Market:</dt>
                    <dd>{selection.marketName}</dd>
                    <dt className="text-right text-ticket-ink/50">Outcome:</dt>
                    <dd>{selection.score ? formatScore(selection.score) : 'Pending'}</dd>
                  </dl>
                </div>
                {isOneUp && result === 'won' && (
                  <p className="flex items-center justify-between gap-2 bg-ticket-ink/5 px-3 py-2 text-sm text-up">
                    1UP achieved! Enjoy your early success!
                    <CircleHelp aria-hidden="true" size={20} className="shrink-0 text-ticket-ink/40" />
                  </p>
                )}
              </div>
            </li>
          )
        })}
        {bet.selections.length === 0 && <li className="px-4 py-6 text-center text-sm text-ticket-ink/60">No selections recorded.</li>}
      </ul>

      <details className="group border-b border-ticket-ink/10 bg-ticket-paper px-4 py-5 text-ticket-ink">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base [&::-webkit-details-marker]:hidden">
          <span>Number of Bets: {bet.selections.length}</span>
          <span className="font-medium text-up">Bet Details</span>
        </summary>
        <dl className="mt-4 flex flex-col gap-2 border-t border-ticket-ink/10 pt-3 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-ticket-ink/60">Ticket ID</dt><dd>{shortBetId(bet.id)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ticket-ink/60">Stake</dt><dd>{ticketMoney(bet.stake_tzs)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ticket-ink/60">Odds</dt><dd>{Number(bet.total_odds).toFixed(2)}</dd></div>
        </dl>
      </details>
      <button type="button" onClick={onTransactions} className="flex w-full items-center justify-between gap-3 bg-ticket-paper px-4 py-5 text-left text-base text-ticket-ink hover:bg-ticket-ink/5">
        Check Transaction History
        <ChevronRight aria-hidden="true" size={20} className="text-up" />
      </button>
      <footer className="flex flex-col items-center gap-3 bg-surface px-4 py-4 text-center text-sm text-muted-foreground">
        <p>Bet placed on {formatBetDateTime(bet.created_at)}</p>
      </footer>
    </div>
  )
}

function HideLostToggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center gap-3">
        <EyeOff aria-hidden="true" size={18} className="text-muted-foreground" />
        <div className="flex flex-col">
          <span id="hide-lost-label" className="text-sm font-bold">Ficha dau zilizopoteza</span>
          <span className="text-xs text-muted-foreground">Dau zilizoshinda na cash out pekee zitaonekana</span>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby="hide-lost-label"
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-primary' : 'bg-background border border-border'}`}
      >
        <span className={`absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-foreground transition-all ${checked ? 'left-5' : 'left-0.5'}`} />
      </button>
    </div>
  )
}

export default function MyBetsSheet({ open, onClose, initialBetId = null }: { open: boolean; onClose: () => void; initialBetId?: string | null }) {
  const [tab, setTab] = useState<BetTab>('open')
  const [openFilter, setOpenFilter] = useState<OpenBetFilter>('all')
  const [selectedBetId, setSelectedBetId] = useState<string | null>(initialBetId)
  const [hideLost, setHideLost] = useState(false)
  const [selectedHistoryBetIds, setSelectedHistoryBetIds] = useState<string[]>([])
  const [isHidingHistory, setIsHidingHistory] = useState(false)
  const [hideHistoryError, setHideHistoryError] = useState('')
  const [showCashoutHelp, setShowCashoutHelp] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const pathname = usePathname()
  const router = useRouter()
  const { data, error, isLoading, mutate: refreshHistory } = useSWR(open ? '/api/bets/history' : null, fetchBetHistory, {
    refreshInterval: 60_000,
    revalidateOnFocus: true,
  })
  const cashoutBetIds = (data?.bets ?? []).filter(isOpenBet).map((bet) => bet.id)
  const cashoutQuoteUrl = open && tab === 'open' && openFilter === 'cashout' && cashoutBetIds.length > 0
    ? `/api/bets/cashout?betIds=${cashoutBetIds.join(',')}`
    : null
  const { data: cashoutQuotes, error: cashoutQuoteError, isLoading: cashoutQuotesLoading } = useSWR<CashoutQuotes>(
    cashoutQuoteUrl,
    fetchCashoutQuotes,
    { refreshInterval: 10_000, revalidateOnFocus: true },
  )
  const { data: liveScores } = useLiveScores(open && tab === 'open' && openFilter === 'live')

  function reuseSlip(selections: ReuseSelection[]) {
    requestSlipReuse(selections)
    onClose()
    if (pathname !== '/') router.push('/')
  }

  function toggleHistoryBet(betId: string) {
    setHideHistoryError('')
    setSelectedHistoryBetIds((current) => current.includes(betId)
      ? current.filter((id) => id !== betId)
      : [...current, betId])
  }

  async function hideSelectedHistoryBets() {
    if (selectedHistoryBetIds.length === 0 || isHidingHistory) return
    setIsHidingHistory(true)
    setHideHistoryError('')
    try {
      const response = await fetch('/api/bets/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betIds: selectedHistoryBetIds }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Imeshindikana kuficha dau kwenye historia.')
      setSelectedHistoryBetIds([])
      await refreshHistory()
    } catch (error) {
      setHideHistoryError(error instanceof Error ? error.message : 'Imeshindikana kuficha dau kwenye historia.')
    } finally {
      setIsHidingHistory(false)
    }
  }

  useEffect(() => {
    if (!open) {
      setSelectedBetId(null)
      setSelectedHistoryBetIds([])
      setHideHistoryError('')
      return
    }
    closeButtonRef.current?.focus()
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [open, onClose])

  if (!open) return null

  const bets = data?.bets ?? []
  const openCount = bets.filter(isOpenBet).length
  const visibleBets = bets.filter((bet) => {
    if (tab === 'open') return isOpenBet(bet)
    if (isOpenBet(bet)) return false
    return !(hideLost && betState(bet) === 'lost')
  })
  const liveEventIds = new Set((liveScores?.events ?? []).map((event) => event.id))
  const displayedBets = tab !== 'open' || openFilter === 'all'
    ? visibleBets
    : openFilter === 'cashout'
      ? visibleBets.filter((bet) => !cashoutQuoteError && cashoutQuotes?.quotes[bet.id]?.available === true
        && typeof cashoutQuotes.quotes[bet.id]?.amountTzs === 'number'
        && Number.isFinite(cashoutQuotes.quotes[bet.id]?.amountTzs)
        && (cashoutQuotes.quotes[bet.id]?.amountTzs ?? 0) > 0)
      : visibleBets.filter((bet) => bet.selections.some((selection) => liveEventIds.has(selection.eventId)))
  const selectedBet = selectedBetId ? bets.find((bet) => bet.id === selectedBetId) ?? null : null
  const emptyMessage = tab === 'settled' && hideLost ? 'Hakuna dau zilizoshinda bado.' : betTabs.find((item) => item.value === tab)?.emptyMessage

  function goHome() {
    onClose()
    if (pathname !== '/') router.push('/')
  }

  function goToTransactions() {
    onClose()
    if (pathname === '/account') {
      window.requestAnimationFrame(() => document.getElementById('wallet-transactions')?.scrollIntoView({ behavior: 'smooth' }))
    } else {
      router.push('/account#wallet-transactions')
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-ticket-paper">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={selectedBet ? undefined : 'my-bets-title'}
        aria-label={selectedBet ? 'Ticket Details' : undefined}
        className="flex h-dvh w-full flex-col overflow-hidden bg-ticket-paper text-ticket-ink"
      >
        {!selectedBet && (
          <header className="flex items-center justify-between gap-2 bg-slip-header px-4 py-3 text-on-media">
            <h2 id="my-bets-title" className="sr-only">Dau zangu</h2>
            <button
              type="button"
              aria-expanded={showCashoutHelp}
              aria-controls="cashout-help"
              onClick={() => setShowCashoutHelp((visible) => !visible)}
              className="inline-flex min-h-10 min-w-0 items-center gap-2 rounded-lg pr-1 text-left text-sm font-semibold transition hover:bg-on-media/10"
            >
              <CircleHelp aria-hidden="true" size={20} className="shrink-0" />
              <span className="truncate">How to Cashout?</span>
            </button>
            <div role="group" className="flex shrink-0 items-center gap-2" aria-label="Salio la akaunti">
              <WalletCards aria-hidden="true" size={20} className="text-on-media/80" />
              <span className="text-base font-black tabular-nums text-brand-gold">
                {typeof data?.balanceTzs === 'number' ? formatMoney(data.balanceTzs) : '—'}
              </span>
            </div>
            <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Funga dirisha la dau" className="grid size-10 shrink-0 place-items-center rounded-lg transition hover:bg-on-media/10">
              <X aria-hidden="true" size={20} />
            </button>
          </header>
        )}

        {!selectedBet && (
          <div role="tablist" aria-label="Aina ya dau" className="grid grid-cols-2 gap-1 bg-ticket-summary px-4 pt-2 text-on-media">
            {betTabs.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={tab === item.value}
                onClick={() => {
                  setTab(item.value)
                  setSelectedHistoryBetIds([])
                  setHideHistoryError('')
                }}
                className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-t-xl px-3 text-sm font-bold transition ${tab === item.value ? 'bg-ticket-paper text-ticket-ink' : 'bg-slip-inactive text-on-media/75 hover:bg-on-media/15 hover:text-on-media'}`}
              >
                {item.label}
                {item.value === 'open' && openCount > 0 && (
                  <span className={`grid min-w-5 place-items-center rounded-full px-1.5 text-xs ${tab === item.value ? 'bg-surface text-ticket-ink' : 'bg-on-media/15 text-on-media'}`}>{openCount}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {!selectedBet && showCashoutHelp && (
          <p id="cashout-help" className="border-b border-on-media/10 bg-slip-header px-4 py-3 text-sm leading-relaxed text-on-media/80">
            Cashout huonekana kwenye dau linalostahili tu wakati quote ya sasa inapatikana. Fungua tiketi ili kukagua na kuthibitisha kiasi kabla ya kuendelea.
          </p>
        )}

        {!selectedBet && tab === 'open' && (
          <div role="group" aria-label="Chuja dau zilizo wazi" className="flex gap-2 overflow-x-auto border-b border-ticket-ink/10 bg-ticket-paper px-4 py-3">
            {([
              { value: 'all', label: 'All' },
              { value: 'cashout', label: 'Cashout Available' },
              { value: 'live', label: 'Live Games' },
            ] as const).map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={openFilter === item.value}
                onClick={() => setOpenFilter(item.value)}
                className={`min-h-11 shrink-0 rounded-full px-5 text-sm font-bold transition ${openFilter === item.value ? 'bg-up text-on-media shadow-sm' : 'border border-ticket-ink/10 bg-ticket-paper text-ticket-ink hover:bg-surface'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className={selectedBet ? 'min-h-0 flex-1 overflow-y-auto' : 'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-surface px-4 py-4'}>
          {isLoading && <p className="py-10 text-center text-sm text-muted-foreground">Inapakia dau…</p>}
          {error && <p role="alert" className="py-10 text-center text-sm text-crash">{error.message}</p>}
          {!isLoading && !error && selectedBet && (
            <BetDetail
              bet={selectedBet}
              onBack={() => setSelectedBetId(null)}
              onHome={goHome}
              onTransactions={goToTransactions}
              onReuse={reuseSlip}
            />
          )}
          {!isLoading && !error && !selectedBet && tab === 'settled' && <HideLostToggle checked={hideLost} onChange={setHideLost} />}
          {!isLoading && !error && !selectedBet && tab === 'settled' && displayedBets.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
              <p className="text-sm text-muted-foreground">Weka alama kwenye dau unalotaka kuliondoa kwenye Bet History.</p>
              {selectedHistoryBetIds.length > 0 && (
                <button
                  type="button"
                  onClick={hideSelectedHistoryBets}
                  disabled={isHidingHistory}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <EyeOff aria-hidden="true" size={18} />
                  {isHidingHistory ? 'Inaficha…' : `Ficha zilizowekwa alama (${selectedHistoryBetIds.length})`}
                </button>
              )}
              {hideHistoryError && <p role="alert" className="text-sm text-crash">{hideHistoryError}</p>}
            </div>
          )}
          {!isLoading && !error && !selectedBet && openFilter === 'cashout' && cashoutQuotesLoading && (
            <p className="py-10 text-center text-sm text-muted-foreground" aria-live="polite">Tunakagua quote halisi za cashout…</p>
          )}
          {!isLoading && !error && !selectedBet && openFilter === 'cashout' && cashoutQuoteError && (
            <p role="alert" className="py-10 text-center text-sm text-crash">Imeshindikana kuthibitisha quote za cashout. Jaribu tena.</p>
          )}
          {!isLoading && !error && !selectedBet && displayedBets.length === 0 && !cashoutQuotesLoading && !cashoutQuoteError && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {visibleBets.length === 0
                ? emptyMessage
                : openFilter === 'live' ? 'Hakuna dau za mechi za live kwa sasa.' : 'Hakuna quote halisi za cashout kwa sasa.'}
            </p>
          )}
          {!isLoading && !error && !selectedBet && displayedBets.length > 0 && (
            <ul className="flex flex-col gap-3">
              {displayedBets.map((bet) => (
                <li key={bet.id} className="flex items-center gap-3">
                  {tab === 'settled' && (
                    <label className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-border bg-card transition hover:bg-muted focus-within:ring-2 focus-within:ring-primary">
                      <input
                        type="checkbox"
                        checked={selectedHistoryBetIds.includes(bet.id)}
                        onChange={() => toggleHistoryBet(bet.id)}
                        aria-label={`Chagua dau ${shortBetId(bet.id)} kuondoa kwenye historia`}
                        className="size-5 accent-primary"
                      />
                    </label>
                  )}
                  <div className="min-w-0 flex-1">
                    <BetCard
                      bet={bet}
                      quoteAmount={openFilter === 'cashout' ? cashoutQuotes?.quotes[bet.id]?.amountTzs ?? undefined : undefined}
                      onOpen={() => setSelectedBetId(bet.id)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
