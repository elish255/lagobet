'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { X } from 'lucide-react'
import { formatDate, formatMoney } from '@/lib/wallet'

type HistorySelection = {
  match: string
  competition: string
  startsAt: string | null
  marketName: string
  outcome: string
  odds: number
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

const betStatusLabels: Record<string, string> = { placed: 'Inasubiri', won: 'Umeshinda', lost: 'Umepoteza', void: 'Imefutwa' }
const betTabs: { value: BetTab; label: string; emptyMessage: string }[] = [
  { value: 'open', label: 'Zilizo wazi', emptyMessage: 'Huna dau zilizo wazi kwa sasa.' },
  { value: 'settled', label: 'Zilizomalizika', emptyMessage: 'Bado hakuna dau zilizomalizika.' },
]

async function fetchBetHistory(url: string): Promise<{ bets: HistoryBet[] }> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error ?? 'Dau hazikupatikana kwa sasa.')
  return body
}

function isOpenBet(bet: HistoryBet) {
  return bet.status === 'placed' && !bet.cashed_out_at
}

function statusText(bet: HistoryBet) {
  if (bet.cashed_out_at) return 'Cash out'
  return betStatusLabels[bet.status] ?? bet.status
}

function BetSlipDetails({ bet, id }: { bet: HistoryBet; id: string }) {
  return (
    <div id={id} className="mt-3 rounded-lg bg-card p-3">
      {bet.selections.length === 0 ? (
        <p className="text-sm text-muted-foreground">Hakuna chaguo lililorekodiwa.</p>
      ) : (
        <ul className="divide-y divide-border">
          {bet.selections.map((selection, index) => (
            <li key={`${bet.id}-${index}`} className="py-2">
              <p className="text-sm font-bold">{selection.match}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{[selection.competition, selection.marketName].filter(Boolean).join(' · ')}</p>
              <div className="mt-1 flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold">{selection.outcome} @ {selection.odds.toFixed(2)}</span>
                {selection.startsAt && <span className="text-xs text-muted-foreground">{formatDate(selection.startsAt)}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Stake</dt>
          <dd className="font-bold">{formatMoney(bet.stake_tzs)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Odds jumla</dt>
          <dd className="font-bold">{Number(bet.total_odds).toFixed(2)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Malipo</dt>
          <dd className="font-bold text-primary">{formatMoney(bet.possible_payout_tzs)}</dd>
        </div>
      </dl>
    </div>
  )
}

export default function MyBetsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<BetTab>('open')
  const [expandedBetId, setExpandedBetId] = useState<string | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const { data, error, isLoading } = useSWR(open ? '/api/bets/history' : null, fetchBetHistory)

  useEffect(() => {
    if (!open) return
    closeButtonRef.current?.focus()
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [open, onClose])

  if (!open) return null

  const bets = data?.bets ?? []
  const visibleBets = bets.filter((bet) => (tab === 'open' ? isOpenBet(bet) : !isOpenBet(bet)))
  const emptyMessage = betTabs.find((item) => item.value === tab)?.emptyMessage

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 sm:items-center">
      <section role="dialog" aria-modal="true" aria-labelledby="my-bets-title" className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-2xl bg-background p-5 shadow-xl sm:rounded-2xl">
        <header className="flex items-center justify-between gap-3">
          <h2 id="my-bets-title" className="text-xl font-black">Dau zangu</h2>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Funga dirisha la dau" className="grid size-11 place-items-center rounded-lg hover:bg-card">
            <X aria-hidden="true" size={20} />
          </button>
        </header>

        <div role="tablist" aria-label="Aina ya dau" className="mt-4 grid grid-cols-2 border-b border-border">
          {betTabs.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`min-h-11 border-b-2 text-sm font-bold ${tab === item.value ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-2 overflow-y-auto">
          {isLoading && <p className="py-10 text-center text-sm text-muted-foreground">Inapakia dau…</p>}
          {error && <p role="alert" className="py-10 text-center text-sm text-crash">{error.message}</p>}
          {!isLoading && !error && visibleBets.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
          {!isLoading && !error && visibleBets.length > 0 && (
            <ul className="divide-y divide-border">
              {visibleBets.map((bet) => {
                const detailsId = `bet-slip-${bet.id}`
                const expanded = expandedBetId === bet.id
                return (
                  <li key={bet.id} className="py-3">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={detailsId}
                      onClick={() => setExpandedBetId(expanded ? null : bet.id)}
                      className="flex min-h-11 w-full items-center justify-between gap-4 text-left"
                    >
                      <div>
                        <p className="text-sm font-bold">Dau {formatMoney(bet.stake_tzs)}</p>
                        <p className="mt-1 text-sm text-muted-foreground">Odds {Number(bet.total_odds).toFixed(2)} · {formatDate(bet.created_at)}</p>
                        {bet.cashed_out_at && <p className="mt-1 text-sm font-semibold text-primary">Umelipwa: {formatMoney(bet.cashout_tzs ?? 0)}</p>}
                      </div>
                      <span className={`text-sm font-semibold ${bet.status === 'won' ? 'text-primary' : bet.status === 'lost' ? 'text-crash' : ''}`}>{statusText(bet)}</span>
                    </button>
                    {expanded && <BetSlipDetails bet={bet} id={detailsId} />}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
