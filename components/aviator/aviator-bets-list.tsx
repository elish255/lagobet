'use client'

import { memo, useState, type CSSProperties } from 'react'
import { formatTzs, type AviatorHistoryBet, type AviatorPublicBet } from '@/lib/aviator'

type Props = {
  bets: AviatorPublicBet[]
  betsCount: number
  myHistory: AviatorHistoryBet[]
  signedIn: boolean
}

type Tab = 'all' | 'previous' | 'top'

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All Bets' },
  { value: 'previous', label: 'Previous' },
  { value: 'top', label: 'Top' },
]

export function multiplierStyle(value: number): CSSProperties {
  if (value >= 10) return { color: 'var(--aviator-high)' }
  if (value >= 2) return { color: 'var(--aviator-mid)' }
  return { color: 'var(--aviator-low)' }
}

export const AviatorBetsList = memo(function AviatorBetsList({ bets, betsCount, myHistory, signedIn }: Props) {
  const [tab, setTab] = useState<Tab>('all')
  const totalWin = bets.reduce((sum, bet) => sum + (bet.payout ?? 0), 0)
  const topWins = bets
    .filter((bet) => bet.payout)
    .sort((a, b) => (b.payout ?? 0) - (a.payout ?? 0))
    .slice(0, 20)

  return (
    <section aria-label="Bets" className="flex flex-col gap-3 rounded-2xl bg-card p-4">
      <div className="flex rounded-full bg-background p-1" role="tablist" aria-label="Bet lists">
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`flex-1 rounded-full py-1.5 text-sm font-semibold ${tab === value ? 'bg-border text-foreground' : 'text-muted-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'all' ? (
        <>
          <div className="flex items-end justify-between">
            <span className="text-sm font-semibold text-foreground">{betsCount} Bets</span>
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums text-foreground">{formatTzs(totalWin)}</p>
              <p className="text-xs text-muted-foreground">Total win TZS</p>
            </div>
          </div>
          <BetsTable
            rows={bets.map((bet, index) => ({ key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout }))}
            empty="No bets in this round yet."
            labelHeader="Player"
          />
        </>
      ) : null}

      {tab === 'previous' ? (
        signedIn ? (
          <BetsTable
            rows={myHistory.map((bet) => ({
              key: bet.id,
              label: new Date(bet.created_at).toLocaleTimeString('sw-TZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' }),
              stake: bet.stake,
              multiplier: bet.multiplier,
              payout: bet.payout,
            }))}
            empty="You have not played Aviator yet."
            labelHeader="Time"
          />
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">Login to see your previous bets.</p>
        )
      ) : null}

      {tab === 'top' ? (
        <BetsTable
          rows={topWins.map((bet, index) => ({ key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout }))}
          empty="No wins in this round yet."
          labelHeader="Player"
        />
      ) : null}
    </section>
  )
})

type Row = { key: string; label: string; stake: number; multiplier: number | null; payout: number | null }

function BetsTable({ rows, empty, labelHeader }: { rows: Row[]; empty: string; labelHeader: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="max-h-96 overflow-y-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th scope="col" className="pb-2 font-medium">{labelHeader}</th>
            <th scope="col" className="pb-2 text-right font-medium">Bet TZS</th>
            <th scope="col" className="pb-2 text-right font-medium">X</th>
            <th scope="col" className="pb-2 text-right font-medium">Win TZS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-border text-foreground">
              <td className="py-2">{row.label}</td>
              <td className="py-2 text-right tabular-nums">{formatTzs(row.stake)}</td>
              <td className="py-2 text-right tabular-nums" style={row.multiplier ? multiplierStyle(row.multiplier) : { color: 'var(--muted-foreground)' }}>
                {row.multiplier ? `${row.multiplier.toFixed(2)}x` : '-'}
              </td>
              <td className="py-2 text-right tabular-nums">{row.payout ? formatTzs(row.payout) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
