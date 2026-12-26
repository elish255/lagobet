'use client'

import { useMemo, useState } from 'react'
import { formatDate, formatMoney, matchesWalletFilter, walletFilters, walletKindLabel, type WalletFilter } from '@/lib/wallet'

type Transaction = { id: string; kind: string; delta_tzs: number | string; balance_after_tzs: number | string; created_at: string }

const filterLabels: Record<WalletFilter, string> = { all: 'Yote', money: 'Pesa', bets: 'Dau', wins: 'Ushindi' }

export default function WalletTransactions({ transactions, loading = false, unavailable = false }: { transactions: Transaction[]; loading?: boolean; unavailable?: boolean }) {
  const [filter, setFilter] = useState<WalletFilter>('all')
  const visible = useMemo(() => transactions.filter((transaction) => matchesWalletFilter(transaction.kind, filter)), [transactions, filter])
  const totals = useMemo(
    () => visible.reduce(
      (sum, transaction) => {
        const delta = Number(transaction.delta_tzs)
        if (delta > 0) sum.in += delta
        else sum.out += Math.abs(delta)
        return sum
      },
      { in: 0, out: 0 },
    ),
    [visible],
  )

  return (
    <article id="wallet-transactions" className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-black">Miamala ya pochi</h2>

      <div role="group" aria-label="Chuja miamala" className="mt-4 flex flex-wrap gap-2">
        {walletFilters.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={`min-h-10 rounded-lg border px-3 text-sm font-bold ${filter === item ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground'}`}
          >
            {filterLabels[item]}
          </button>
        ))}
      </div>

      {visible.length > 0 && (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-background p-3"><dt className="text-muted-foreground">Imeingia</dt><dd className="mt-1 font-black text-primary">+{formatMoney(totals.in)}</dd></div>
          <div className="rounded-lg bg-background p-3"><dt className="text-muted-foreground">Imetoka</dt><dd className="mt-1 font-black">-{formatMoney(totals.out)}</dd></div>
        </dl>
      )}

      {visible.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{loading ? 'Inapakia miamala…' : unavailable ? 'Miamala haipatikani kwa sasa.' : transactions.length === 0 ? 'Bado hakuna miamala.' : 'Hakuna miamala ya aina hii.'}</p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {visible.map((transaction) => {
            const delta = Number(transaction.delta_tzs)
            return (
              <li key={transaction.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold">{walletKindLabel(transaction.kind)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{formatDate(transaction.created_at)} · Salio {formatMoney(transaction.balance_after_tzs)}</p>
                </div>
                <span className={`shrink-0 text-sm font-black ${delta > 0 ? 'text-primary' : ''}`}>{delta > 0 ? '+' : ''}{formatMoney(transaction.delta_tzs)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </article>
  )
}
