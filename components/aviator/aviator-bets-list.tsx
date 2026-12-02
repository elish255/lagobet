'use client'

import { memo, useState } from 'react'
import { formatTzs, multiplierTone, type AviatorHistoryBet, type AviatorPublicBet } from '@/lib/aviator'

type Props = {
  bets: AviatorPublicBet[]
  betsCount: number
  myHistory: AviatorHistoryBet[]
  signedIn: boolean
}

export const AviatorBetsList = memo(function AviatorBetsList({ bets, betsCount, myHistory, signedIn }: Props) {
  const [tab, setTab] = useState<'all' | 'mine'>('all')
  const totalStake = bets.reduce((sum, bet) => sum + bet.stake, 0)

  return (
    <section aria-label="Madau" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex rounded-full bg-background p-1" role="tablist">
        {(['all', 'mine'] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`flex-1 rounded-full py-1.5 text-sm font-semibold ${tab === value ? 'bg-card text-foreground' : 'text-muted-foreground'}`}
          >
            {value === 'all' ? 'Madau yote' : 'Madau yangu'}
          </button>
        ))}
      </div>

      {tab === 'all' ? (
        <>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Madau raundi hii</span>
            <span className="font-semibold tabular-nums text-foreground">{betsCount} · TZS {formatTzs(totalStake)}</span>
          </div>
          <BetsTable
            rows={bets.map((bet, index) => ({ key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout }))}
            empty="Bado hakuna madau kwenye raundi hii."
            labelHeader="Mchezaji"
          />
        </>
      ) : signedIn ? (
        <BetsTable
          rows={myHistory.map((bet) => ({
            key: bet.id,
            label: new Date(bet.created_at).toLocaleTimeString('sw-TZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' }),
            stake: bet.stake,
            multiplier: bet.multiplier,
            payout: bet.payout,
          }))}
          empty="Bado hujacheza Aviator."
          labelHeader="Saa"
        />
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">Ingia ili kuona madau yako.</p>
      )}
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
            <th scope="col" className="pb-2 text-right font-medium">Dau</th>
            <th scope="col" className="pb-2 text-right font-medium">X</th>
            <th scope="col" className="pb-2 text-right font-medium">Ushindi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={`border-t border-border ${row.payout ? 'text-primary' : 'text-foreground'}`}>
              <td className="py-2">{row.label}</td>
              <td className="py-2 text-right tabular-nums">{formatTzs(row.stake)}</td>
              <td className={`py-2 text-right tabular-nums ${row.multiplier ? multiplierTone(row.multiplier) : 'text-muted-foreground'}`}>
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
