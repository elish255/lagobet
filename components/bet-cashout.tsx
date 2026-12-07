'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { formatMoney } from '@/lib/wallet'

export const cashoutBetStatuses = ['open', 'pending'] as const

type CashoutQuote = { available: boolean; amountTzs: number | null; message: string | null }

async function fetchQuote(url: string): Promise<CashoutQuote> {
  const response = await fetch(url)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Thamani ya cash out haikupatikana.')
  return result
}

export default function BetCashout({ betId }: { betId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const { data: quote, error, mutate } = useSWR<CashoutQuote>(`/api/bets/cashout?betId=${encodeURIComponent(betId)}`, fetchQuote, {
    refreshInterval: 10_000,
    revalidateOnFocus: true,
  })

  async function cashOut() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/bets/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betId }),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Cash out imeshindikana.')
        await mutate()
        return
      }
      setMessage(`Cash out imekamilika: ${formatMoney(result.amountTzs)} imeingia kwenye salio lako.`)
      router.refresh()
    } catch {
      setMessage('Mtandao haupatikani. Angalia historia ya dau kabla ya kujaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <p className="mt-2 text-sm text-muted-foreground">Cash out haipatikani kwa sasa.</p>
  if (!quote) return <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">Tunakagua cash out…</p>

  return (
    <div className="mt-2 flex flex-col gap-2">
      {quote.available && quote.amountTzs !== null ? (
        <button
          type="button"
          onClick={cashOut}
          disabled={busy}
          className="min-h-10 self-start rounded-lg bg-primary px-3 text-sm font-black text-primary-foreground disabled:opacity-60"
        >
          {busy ? 'Tafadhali subiri…' : `Cash out ${formatMoney(quote.amountTzs)}`}
        </button>
      ) : (
        <p className="text-sm text-muted-foreground">{quote.message}</p>
      )}
      {message && <p role="status" aria-live="polite" className="text-sm leading-relaxed">{message}</p>}
    </div>
  )
}
