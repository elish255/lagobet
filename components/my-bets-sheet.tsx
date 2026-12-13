'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ChevronLeft, ChevronRight, EyeOff, RotateCcw, Trophy, X } from 'lucide-react'
import BetCashout from '@/components/bet-cashout'
import { useLiveScores } from '@/components/use-live-scores'
import { requestSlipReuse, type ReuseSelection } from '@/lib/reuse-slip'
import { formatDate, formatMoney } from '@/lib/wallet'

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
type BetState = 'pending' | 'won' | 'lost' | 'cashout' | 'void'

const betTabs: { value: BetTab; label: string; emptyMessage: string }[] = [
  { value: 'open', label: 'Zilizo wazi', emptyMessage: 'Huna dau zilizo wazi kwa sasa.' },
  { value: 'settled', label: 'Zilizomalizika', emptyMessage: 'Bado hakuna dau zilizomalizika.' },
]

const betStateBadge: Record<BetState, { label: string; className: string }> = {
  pending: { label: 'Inasubiri', className: 'bg-card text-muted-foreground border border-border' },
  won: { label: 'Imeshinda', className: 'bg-primary/15 text-brand-text ring-1 ring-primary' },
  lost: { label: 'Imepoteza', className: 'bg-crash text-foreground' },
  cashout: { label: 'Cash out', className: 'bg-primary text-primary-foreground' },
  void: { label: 'Imefutwa', className: 'bg-card text-muted-foreground border border-border' },
}

const resultStyles: Record<SelectionResult, { label: string; dot: string; text: string; pill: string }> = {
  pending: { label: 'Inasubiri', dot: 'bg-muted-foreground', text: 'text-foreground', pill: 'border-border' },
  won: { label: 'Imeshinda', dot: 'bg-primary', text: 'text-brand-text', pill: 'border-primary' },
  lost: { label: 'Imepoteza', dot: 'bg-crash', text: 'text-crash', pill: 'border-crash' },
  void: { label: 'Imefutwa', dot: 'border border-muted-foreground bg-transparent', text: 'text-muted-foreground', pill: 'border-border' },
}

const legendOrder: SelectionResult[] = ['pending', 'won', 'lost', 'void']

async function fetchBetHistory(url: string): Promise<{ bets: HistoryBet[] }> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error ?? 'Dau hazikupatikana kwa sasa.')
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
  if (selection.result && selection.result !== 'pending') return selection.result
  if (bet.status === 'won' && !bet.cashed_out_at) return 'won'
  return 'pending'
}

function resultCounts(bet: HistoryBet) {
  const counts: Record<SelectionResult, number> = { pending: 0, won: 0, lost: 0, void: 0 }
  for (const selection of bet.selections) counts[selectionResult(bet, selection)] += 1
  return counts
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
  return bet.possible_payout_tzs
}

function payoutProfit(bet: HistoryBet) {
  return Math.max(0, Number(bet.possible_payout_tzs) - Number(bet.stake_tzs))
}

function SummaryRow({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3.5">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`font-mono text-base font-bold tabular-nums ${accent ? 'text-brand-text' : ''}`}>{value}</dd>
    </div>
  )
}

function StateBadge({ bet }: { bet: HistoryBet }) {
  const badge = betStateBadge[betState(bet)]
  return <span className={`rounded-md px-2 py-0.5 text-xs font-black ${badge.className}`}>{badge.label}</span>
}

function ResultCounters({ bet }: { bet: HistoryBet }) {
  const counts = resultCounts(bet)
  const visible = legendOrder.filter((result) => counts[result] > 0)
  return (
    <ul aria-label="Matokeo ya mechi" className="flex flex-wrap items-center gap-1.5">
      {visible.map((result) => (
        <li key={result} className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-black ${resultStyles[result].pill}`}>
          <span aria-hidden="true" className={`size-2 rounded-full ${resultStyles[result].dot}`} />
          {counts[result]}
          <span className="sr-only">{resultStyles[result].label}</span>
        </li>
      ))}
    </ul>
  )
}

function StatCell({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-3 first:pl-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`text-sm font-black tabular-nums ${className}`}>{value}</dd>
    </div>
  )
}

function BetCard({ bet, onOpen }: { bet: HistoryBet; onOpen: () => void }) {
  const state = betState(bet)
  const resultStat =
    state === 'lost'
      ? { label: 'Umepoteza', value: formatMoney(bet.stake_tzs), className: 'text-crash' }
      : {
          label: state === 'cashout' ? 'Umelipwa' : state === 'won' ? 'Umeshinda' : 'Malipo',
          value: formatMoney(payoutAmount(bet)),
          className: state === 'won' || state === 'cashout' ? 'text-primary' : '',
        }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-3 rounded-xl border border-border bg-card p-4 text-left transition hover:border-primary/50"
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

function BetDetail({ bet, onBack, onReuse }: { bet: HistoryBet; onBack: () => void; onReuse: (selections: ReuseSelection[]) => void }) {
  const reusable = reusableSelections(bet)
  const state = betState(bet)
  const { data: liveScores } = useLiveScores(state === 'pending')
  const liveEvents = new Map((liveScores?.events ?? []).map((event) => [event.id, event]))

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={onBack} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg pr-2 text-sm font-semibold text-muted-foreground transition hover:text-foreground">
            <ChevronLeft aria-hidden="true" size={18} />
            Rudi
          </button>
          <h3 className="truncate text-lg font-black">Tiketi ya dau</h3>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-black ${betStateBadge[state].className}`}>{betStateBadge[state].label}</span>
      </div>

      {state === 'won' && (
        <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-brand-deep to-pitch-from p-5 text-on-media">
          <Trophy aria-hidden="true" size={40} className="shrink-0 text-brand-gold" />
          <p className="flex min-w-0 flex-col gap-1.5">
            <span className="text-sm text-on-media/75">Tiketi hii imeshinda</span>
            <span className="font-mono text-3xl font-bold leading-none tabular-nums text-primary">{formatMoney(payoutAmount(bet))}</span>
          </p>
        </div>
      )}

      <article className="overflow-hidden rounded-2xl border border-border bg-card">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
          <h4 className="text-base font-black">{betTypeLabel(bet)}</h4>
          <span className="font-mono text-sm font-semibold tabular-nums text-muted-foreground">#{shortBetId(bet.id)}</span>
        </header>

        {bet.selections.length > 1 && (
          <div className="border-b border-border px-4 py-3">
            <ResultCounters bet={bet} />
          </div>
        )}

        <dl className="flex flex-col divide-y divide-border px-4">
          <SummaryRow label="Odds" value={Number(bet.total_odds).toFixed(2)} />
          <SummaryRow label="Dau" value={formatMoney(bet.stake_tzs)} />
          {state !== 'lost' && <SummaryRow label="Ushindi unaowezekana" value={formatMoney(payoutProfit(bet))} />}
          {state !== 'lost' && (
            <SummaryRow
              label={state === 'cashout' ? 'Umelipwa' : 'Malipo'}
              value={formatMoney(payoutAmount(bet))}
              accent={state === 'won' || state === 'cashout'}
            />
          )}
        </dl>

        {isOpenBet(bet) && (
          <div className="border-t border-border px-4 py-3">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Cash out</p>
            <BetCashout betId={bet.id} />
          </div>
        )}

        {bet.selections.length === 0 ? (
          <p className="border-t border-border px-4 py-6 text-center text-sm text-muted-foreground">Hakuna chaguo lililorekodiwa.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border border-t border-border">
            {bet.selections.map((selection, index) => {
              const result = selectionResult(bet, selection)
              const style = resultStyles[result]
              const liveEvent = selection.eventId ? liveEvents.get(selection.eventId) : undefined
              return (
                <li key={`${bet.id}-${index}`} className="flex flex-col gap-2 px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground">{selection.startsAt ? formatDate(selection.startsAt) : ''}</span>
                    <span className="flex shrink-0 items-center gap-2.5 font-mono text-sm font-bold tabular-nums">
                      <span className={`inline-flex items-center gap-1.5 ${style.text}`}>
                        <span aria-hidden="true" className={`size-2 rounded-full ${style.dot}`} />
                        {selection.odds.toFixed(2)}
                        <span className="sr-only">{style.label}</span>
                      </span>
                      {liveEvent ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="rounded bg-primary px-1.5 py-0.5 font-sans text-[10px] font-black uppercase text-primary-foreground">Live</span>
                          {liveEvent.home_score ?? 0}-{liveEvent.away_score ?? 0}
                          {liveEvent.minute != null && <span className="text-muted-foreground">{liveEvent.minute}&apos;</span>}
                        </span>
                      ) : (
                        selection.score && <span className="text-muted-foreground">{selection.score}</span>
                      )}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-bold text-pretty">{selection.match}</span>
                    {selection.competition && <span className="text-xs text-muted-foreground">{selection.competition}</span>}
                    <span className="text-xs font-black">{[selection.marketName, selection.outcome].filter(Boolean).join(' · ')}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <p className="border-t border-border bg-background px-4 py-3 text-center text-xs text-muted-foreground">Dau liliwekwa {formatDate(bet.created_at)}</p>
      </article>

      <ul aria-label="Maana ya rangi" className="flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
        {legendOrder.map((result) => (
          <li key={result} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2 rounded-full ${resultStyles[result].dot}`} />
            {resultStyles[result].label}
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => onReuse(reusable)}
        disabled={reusable.length === 0}
        className="mx-auto inline-flex min-h-13 w-full max-w-sm items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-extrabold uppercase tracking-wide text-primary-foreground transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RotateCcw aria-hidden="true" size={16} />
        Re-use
        <span className="grid min-w-5 place-items-center rounded-full bg-primary-foreground/15 px-1.5 text-xs">{reusable.length}</span>
      </button>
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
  const [selectedBetId, setSelectedBetId] = useState<string | null>(initialBetId)
  const [hideLost, setHideLost] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const pathname = usePathname()
  const router = useRouter()
  const { data, error, isLoading } = useSWR(open ? '/api/bets/history' : null, fetchBetHistory)

  function reuseSlip(selections: ReuseSelection[]) {
    requestSlipReuse(selections)
    onClose()
    if (pathname !== '/') router.push('/')
  }

  useEffect(() => {
    if (!open) {
      setSelectedBetId(null)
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
  const selectedBet = selectedBetId ? bets.find((bet) => bet.id === selectedBetId) ?? null : null
  const emptyMessage = tab === 'settled' && hideLost ? 'Hakuna dau zilizoshinda bado.' : betTabs.find((item) => item.value === tab)?.emptyMessage

  return (
    <div className="fixed inset-0 z-50 bg-background">
      <section role="dialog" aria-modal="true" aria-labelledby="my-bets-title" className="flex h-dvh w-full flex-col overflow-hidden p-4">
        <header className="flex items-center justify-between gap-3">
          <h2 id="my-bets-title" className="text-xl font-black">Dau zangu</h2>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Funga dirisha la dau" className="grid size-11 place-items-center rounded-lg hover:bg-card">
            <X aria-hidden="true" size={20} />
          </button>
        </header>

        {!selectedBet && (
          <div role="tablist" aria-label="Aina ya dau" className="mt-2 grid grid-cols-2 border-b border-border">
            {betTabs.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={tab === item.value}
                onClick={() => setTab(item.value)}
                className={`inline-flex min-h-11 items-center justify-center gap-2 border-b-2 text-sm font-bold ${tab === item.value ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                {item.label}
                {item.value === 'open' && openCount > 0 && (
                  <span className="grid min-w-5 place-items-center rounded-full bg-card px-1.5 text-xs">{openCount}</span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {isLoading && <p className="py-10 text-center text-sm text-muted-foreground">Inapakia dau…</p>}
          {error && <p role="alert" className="py-10 text-center text-sm text-crash">{error.message}</p>}
          {!isLoading && !error && selectedBet && <BetDetail bet={selectedBet} onBack={() => setSelectedBetId(null)} onReuse={reuseSlip} />}
          {!isLoading && !error && !selectedBet && tab === 'settled' && <HideLostToggle checked={hideLost} onChange={setHideLost} />}
          {!isLoading && !error && !selectedBet && visibleBets.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
          {!isLoading && !error && !selectedBet && visibleBets.length > 0 && (
            <ul className="flex flex-col gap-3">
              {visibleBets.map((bet) => (
                <li key={bet.id}>
                  <BetCard bet={bet} onOpen={() => setSelectedBetId(bet.id)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
