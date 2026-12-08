'use client'

import Link from 'next/link'
import { FormEvent, useRef, useState } from 'react'
import useSWR from 'swr'
import { ArrowLeft, ArrowDownToLine } from 'lucide-react'
import { formatMoney } from '@/lib/wallet'
import { DEFAULT_DEPOSIT_LIMITS, fetchPublicSettings, type PublicSettings } from '@/lib/settings'

const providers = ['Tigo', 'Airtel', 'Halopesa', 'Azampesa', 'Mpesa'] as const
type Provider = (typeof providers)[number]

export default function DepositPanel() {
  const [amount, setAmount] = useState('25000')
  const [phone, setPhone] = useState('')
  const [provider, setProvider] = useState<Provider>('Mpesa')
  const [paymentId, setPaymentId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const depositKey = useRef<string | null>(null)
  const { data: settings } = useSWR<PublicSettings>('/api/settings', fetchPublicSettings, { refreshInterval: 15_000, revalidateOnFocus: true })
  const depositLimits = settings?.deposit ?? DEFAULT_DEPOSIT_LIMITS

  async function startDeposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    depositKey.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/payments/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(amount), phone, provider, idempotencyKey: depositKey.current }),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Imeshindikana kuanzisha malipo.')
        if (response.status >= 500) return
        depositKey.current = null
        return
      }
      depositKey.current = null
      setPaymentId(result.depositId)
      setMessage('Ombi limetumwa. Thibitisha kwenye simu yako, kisha bonyeza "Angalia hali ya malipo".')
    } catch {
      setMessage('Mtandao haupatikani. Ombi linaweza kuwa limefika; angalia historia kabla ya kujaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  async function refreshPayment() {
    if (!paymentId) return
    setBusy(true)
    setMessage('Tunaangalia hali ya malipo…')
    try {
      const response = await fetch(`/api/payments/${encodeURIComponent(paymentId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Hali ya malipo haikupatikana.')
        return
      }
      setMessage(result.status === 'paid' ? 'Malipo yamethibitishwa na pochi imesasishwa.' : result.status === 'failed' ? 'Malipo hayakufanikiwa.' : 'Malipo bado yanasubiri uthibitisho wa simu.')
    } catch {
      setMessage('Hali ya malipo haikupatikana. Jaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-bold text-foreground hover:bg-card">
          <ArrowLeft aria-hidden="true" size={18} /> Rudi
        </Link>
        <span className="text-lg font-black tracking-wide">LAGO<span className="text-primary">BET</span></span>
      </header>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <ArrowDownToLine aria-hidden="true" size={22} className="text-primary" /> Weka fedha
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Kiwango cha chini ni {formatMoney(depositLimits.min_tzs)}, cha juu ni {formatMoney(depositLimits.max_tzs)}. Deposit yako ya kwanza ikithibitishwa, TZS 10,000 ya bonasi itaingia moja kwa moja kwenye balance yako.
        </p>

        <form className="mt-6 flex flex-col gap-4" onSubmit={startDeposit}>
          <div className="flex flex-col gap-2">
            <label htmlFor="deposit-amount" className="text-sm font-semibold">Kiasi (TZS)</label>
            <input
              id="deposit-amount"
              type="number"
              inputMode="numeric"
              min={depositLimits.min_tzs}
              max={depositLimits.max_tzs}
              step="1"
              required
              value={amount}
              onChange={(event) => { depositKey.current = null; setAmount(event.target.value) }}
              className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="deposit-phone" className="text-sm font-semibold">Namba ya simu</label>
            <input
              id="deposit-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              pattern="0[67][0-9]{8}"
              placeholder="0712345678"
              required
              value={phone}
              onChange={(event) => { depositKey.current = null; setPhone(event.target.value) }}
              className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="deposit-provider" className="text-sm font-semibold">Mtandao wa simu</label>
            <select
              id="deposit-provider"
              value={provider}
              onChange={(event) => { depositKey.current = null; setProvider(event.target.value as Provider) }}
              className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm"
            >
              {providers.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <button disabled={busy} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">
            {busy ? 'Tafadhali subiri…' : 'Tuma ombi la malipo'}
          </button>
        </form>

        {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{message}</p>}
        {paymentId && (
          <button type="button" onClick={refreshPayment} disabled={busy} className="mt-3 min-h-11 w-full rounded-lg border border-foreground/30 px-4 text-sm font-bold text-foreground hover:bg-background disabled:opacity-60">
            Angalia hali ya malipo
          </button>
        )}
      </section>
    </main>
  )
}
