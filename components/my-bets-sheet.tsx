'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { X } from 'lucide-react'
import { formatDate, formatMoney } from '@/lib/wallet'

type HistoryBet = {
  id: string
  stake_tzs: number | string
  total_odds: number | string
  status: string
  created_at: string
  cashed_out_at: string | null
  cashout_tzs: number | string | null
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

export default function MyBetsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<BetTab>('open')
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
              {visibleBets.map((bet) => (
                <li key={bet.id} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-bold">Dau {formatMoney(bet.stake_tzs)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">Odds {Number(bet.total_odds).toFixed(2)} · {formatDate(bet.created_at)}</p>
                    {bet.cashed_out_at && <p className="mt-1 text-sm font-semibold text-primary">Umelipwa: {formatMoney(bet.cashout_tzs ?? 0)}</p>}
                  </div>
                  <span className={`text-sm font-semibold ${bet.status === 'won' ? 'text-primary' : bet.status === 'lost' ? 'text-crash' : ''}`}>{statusText(bet)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
