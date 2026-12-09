'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { CreditCard } from 'lucide-react'
import { formatMoney } from '@/lib/wallet'

export const cashoutBetStatuses = ['open', 'pending'] as const

const CASHOUT_UNAVAILABLE_MESSAGE = 'Cashout not available right now'

type CashoutQuote = { available: boolean; amountTzs: number | null; message: string | null }

async function fetchQuote(url: string): Promise<CashoutQuote> {
  const response = await fetch(url)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? CASHOUT_UNAVAILABLE_MESSAGE)
  return result
}

const buttonClassName =
  'min-h-10 self-start rounded-lg bg-primary px-3 text-sm font-black text-primary-foreground disabled:opacity-60'

export default function BetCashout({ betId }: { betId: string }) {
  const router = useRouter()
  const [requested, setRequested] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const quoteUrl = `/api/bets/cashout?betId=${encodeURIComponent(betId)}`
  const { data: quote, error, mutate } = useSWR<CashoutQuote>(requested ? quoteUrl : null, fetchQuote, {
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
      setRequested(false)
      router.refresh()
    } catch {
      setMessage('Mtandao haupatikani. Angalia historia ya dau kabla ya kujaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  const feedback = message && <p role="status" aria-live="polite" className="text-sm leading-relaxed">{message}</p>

  if (!requested) {
    return (
      <div className="mt-2 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2">
          <span className="flex items-center gap-2 text-sm font-medium text-card-foreground">
            <CreditCard className="size-4" aria-hidden="true" />
            Cashout
          </span>
          <button
            type="button"
            onClick={() => setRequested(true)}
            className="min-h-9 rounded-md bg-primary px-4 text-sm font-black uppercase tracking-wide text-primary-foreground"
          >
            Request
          </button>
        </div>
        {feedback}
      </div>
    )
  }

  const amountTzs = quote?.available && quote.amountTzs !== null ? quote.amountTzs : null

  if (error || (quote && amountTzs === null)) {
    return (
      <div className="mt-2 flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{CASHOUT_UNAVAILABLE_MESSAGE}</p>
        {feedback}
      </div>
    )
  }

  if (amountTzs === null) {
    return (
      <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
        Tunakagua cash out…
      </p>
    )
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <p className="text-sm font-bold">Cashout: {formatMoney(amountTzs)}</p>
      <button type="button" onClick={cashOut} disabled={busy} className={buttonClassName}>
        {busy ? 'Tafadhali subiri…' : 'Accept'}
      </button>
      {feedback}
    </div>
  )
}
