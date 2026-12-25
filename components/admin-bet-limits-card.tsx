'use client'

import { FormEvent, useState } from 'react'
import useSWR from 'swr'
import { BET_MIN_CEILING, BET_MIN_FLOOR, fetchPublicSettings, type PublicSettings } from '@/lib/settings'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const QUICK_STEPS = [-500, -100, 100, 500]

export default function AdminBetLimitsCard() {
  const { data, mutate, isLoading } = useSWR<PublicSettings>('/api/settings', fetchPublicSettings)
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const current = data?.bets.min_tzs
  const value = draft ?? (current !== undefined ? String(current) : '')
  const numeric = Number(value)

  function adjust(step: number) {
    const base = Number.isFinite(numeric) ? numeric : current ?? BET_MIN_FLOOR
    setDraft(String(Math.min(Math.max(base + step, BET_MIN_FLOOR), BET_MIN_CEILING)))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betMin: numeric }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Dau la chini halikuhifadhiwa.')
      setMessage(`Imehifadhiwa. Dau la chini sasa ni ${money(result.bets.min_tzs)} kwa bets zote za michezo.`)
      setDraft(null)
      await mutate()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Dau la chini halikuhifadhiwa.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-black">Dau la chini (minimum stake)</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Ongeza au punguza kiasi cha chini ambacho mtumiaji anaweza kuweka kwenye bet ya michezo. Database inakithibitisha kila dau, kwa hiyo hakiwezi kukwepwa.</p>
      {current !== undefined && <p className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">Sasa hivi: <strong>{money(current)}</strong> hadi <strong>{money(data!.bets.max_tzs)}</strong></p>}
      <form className="mt-5 flex flex-col gap-4" onSubmit={save}>
        <label className="flex flex-col gap-2 text-sm font-semibold">Dau la chini (TZS)
          <input type="number" inputMode="numeric" required min={BET_MIN_FLOOR} max={BET_MIN_CEILING} step="1" value={value} onChange={(event) => setDraft(event.target.value)} disabled={isLoading} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" />
        </label>
        <div className="flex flex-wrap gap-2" aria-label="Badilisha haraka">
          {QUICK_STEPS.map((step) => (
            <button key={step} type="button" onClick={() => adjust(step)} disabled={isLoading} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm font-bold tabular-nums hover:border-primary">
              {step > 0 ? '+' : '−'}{Math.abs(step).toLocaleString('en-US')}
            </button>
          ))}
        </div>
        <button type="submit" disabled={busy || isLoading || !Number.isSafeInteger(numeric) || numeric < BET_MIN_FLOOR || numeric > BET_MIN_CEILING || numeric === current} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-50">
          {busy ? 'Inahifadhi…' : 'Hifadhi dau la chini'}
        </button>
        {message && <p className="text-sm text-muted-foreground" role="status">{message}</p>}
      </form>
    </section>
  )
}
