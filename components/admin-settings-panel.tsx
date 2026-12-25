'use client'

import { FormEvent, useEffect, useState } from 'react'
import useSWR from 'swr'
import { Music, RotateCcw, Upload } from 'lucide-react'
import AdminBetLimitsCard from '@/components/admin-bet-limits-card'
import { DEPOSIT_LIMIT_CEILING, DEPOSIT_LIMIT_FLOOR, DEFAULT_WITHDRAWAL_SETTINGS, WITHDRAWAL_LIMIT_CEILING, fetchPublicSettings, type PublicSettings, type SoundKind, type WithdrawalTier } from '@/lib/settings'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const SOUND_LABELS: Record<SoundKind, { title: string; hint: string }> = {
  fly: { title: 'Mlio wa ndege ikiruka', hint: 'Hucheza kwa mzunguko (loop) muda wote ndege ikiwa angani.' },
  crash: { title: 'Mlio wa ndege ikianguka', hint: 'Hucheza mara moja ndege inapoanguka (crash).' },
}

export default function AdminSettingsPanel() {
  const { data, mutate, isLoading } = useSWR<PublicSettings>('/api/settings', fetchPublicSettings)
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [limitsBusy, setLimitsBusy] = useState(false)
  const [limitsMessage, setLimitsMessage] = useState('')
  const [withdrawMin, setWithdrawMin] = useState(String(DEFAULT_WITHDRAWAL_SETTINGS.min_tzs))
  const [withdrawMax, setWithdrawMax] = useState(String(DEFAULT_WITHDRAWAL_SETTINGS.max_tzs))
  const [withdrawTiers, setWithdrawTiers] = useState<WithdrawalTier[]>(DEFAULT_WITHDRAWAL_SETTINGS.tiers)
  const [withdrawBusy, setWithdrawBusy] = useState(false)
  const [withdrawStatus, setWithdrawStatus] = useState('')

  useEffect(() => {
    if (!data) return
    setMin((current) => current || String(data.deposit.min_tzs))
    setMax((current) => current || String(data.deposit.max_tzs))
    setWithdrawMin((current) => current || String(data.withdrawal.min_tzs))
    setWithdrawMax((current) => current || String(data.withdrawal.max_tzs))
    setWithdrawTiers((current) => current === DEFAULT_WITHDRAWAL_SETTINGS.tiers ? data.withdrawal.tiers : current)
  }, [data])

  async function saveLimits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLimitsBusy(true)
    setLimitsMessage('')
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ depositMin: Number(min), depositMax: Number(max) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Viwango havikuhifadhiwa.')
      setLimitsMessage(`Imehifadhiwa. Watumiaji sasa wataona kiwango cha chini ${money(result.deposit.min_tzs)} na cha juu ${money(result.deposit.max_tzs)}.`)
      await mutate()
    } catch (error) {
      setLimitsMessage(error instanceof Error ? error.message : 'Viwango havikuhifadhiwa.')
    } finally {
      setLimitsBusy(false)
    }
  }

  async function saveWithdrawalSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWithdrawBusy(true)
    setWithdrawStatus('')
    try {
      const response = await fetch('/api/admin/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ withdrawalMin: Number(withdrawMin), withdrawalMax: Number(withdrawMax), withdrawalTiers: withdrawTiers }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Mipangilio haikuhifadhiwa.')
      setWithdrawStatus('Viwango vya Withdrawal vimehifadhiwa. Watumiaji wataona mabadiliko ndani ya sekunde chache.')
      await mutate()
    } catch (error) { setWithdrawStatus(error instanceof Error ? error.message : 'Mipangilio haikuhifadhiwa.') }
    finally { setWithdrawBusy(false) }
  }

  const minValue = Number(min)

  return (
    <div className="grid max-w-5xl gap-5 lg:grid-cols-2">
      <AdminBetLimitsCard />
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Viwango vya deposit</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Badilisha kiwango cha chini na cha juu cha kuweka fedha. Mabadiliko yanaonekana upande wa mtumiaji moja kwa moja ndani ya sekunde chache, na seva inavitumia kuthibitisha kila ombi.</p>
        {data && <p className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">Sasa hivi: <strong>{money(data.deposit.min_tzs)}</strong> hadi <strong>{money(data.deposit.max_tzs)}</strong></p>}
        <form className="mt-5 flex flex-col gap-4" onSubmit={saveLimits}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm font-semibold">Kiwango cha chini (TZS)
              <input type="number" inputMode="numeric" required min={DEPOSIT_LIMIT_FLOOR} max={DEPOSIT_LIMIT_CEILING} step="1" value={min} onChange={(event) => setMin(event.target.value)} disabled={isLoading} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" />
            </label>
            <label className="flex flex-col gap-2 text-sm font-semibold">Kiwango cha juu (TZS)
              <input type="number" inputMode="numeric" required min={Number.isFinite(minValue) && minValue > 0 ? minValue : DEPOSIT_LIMIT_FLOOR} max={DEPOSIT_LIMIT_CEILING} step="1" value={max} onChange={(event) => setMax(event.target.value)} disabled={isLoading} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Viwango vya haraka vya chini">
            {[1_000, 5_000, 10_000, 25_000, 50_000].map((value) => (
              <button key={value} type="button" onClick={() => setMin(String(value))} className={`rounded-lg border px-3 py-2 text-xs font-bold ${Number(min) === value ? 'border-primary text-primary' : 'border-border'}`}>{money(value)}</button>
            ))}
          </div>
          <button type="submit" disabled={limitsBusy || isLoading} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{limitsBusy ? 'Inahifadhi…' : 'Hifadhi viwango'}</button>
        </form>
        {limitsMessage && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{limitsMessage}</p>}
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6 lg:col-span-2">
        <h2 className="text-xl font-black">Mipangilio ya Withdrawal</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Badilisha kiwango cha chini na cha juu, pamoja na majina na kiasi cha kila chaguo litakaloonekana kwa mtumiaji. Kiasi kinachotumwa lazima kiwe mojawapo ya viwango vilivyo hapa.</p>
        <form onSubmit={saveWithdrawalSettings} className="mt-5 flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm font-semibold">Kiwango cha chini (TZS)<input type="number" min="1" max={WITHDRAWAL_LIMIT_CEILING} step="1" required value={withdrawMin} onChange={(event) => setWithdrawMin(event.target.value)} className="min-h-11 rounded-lg border border-border bg-background px-3" /></label>
            <label className="flex flex-col gap-2 text-sm font-semibold">Kiwango cha juu (TZS)<input type="number" min="1" max={WITHDRAWAL_LIMIT_CEILING} step="1" required value={withdrawMax} onChange={(event) => setWithdrawMax(event.target.value)} className="min-h-11 rounded-lg border border-border bg-background px-3" /></label>
          </div>
          <div className="flex items-center justify-between gap-3"><h3 className="font-bold">Majina na viwango vya amount</h3><button type="button" disabled={withdrawTiers.length >= 20} onClick={() => setWithdrawTiers((items) => [...items, { name: `Kiwango ${items.length + 1}`, amount_tzs: Number(withdrawMin) || 200000 }])} className="min-h-10 rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-50">+ Ongeza kiwango</button></div>
          <div className="flex flex-col gap-3">{withdrawTiers.map((tier, index) => <div key={index} className="grid gap-2 rounded-lg border border-border bg-background p-3 sm:grid-cols-[1fr_1fr_auto]">
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Jina la kiwango<input value={tier.name} maxLength={40} onChange={(event) => setWithdrawTiers((items) => items.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} required className="min-h-10 rounded-lg border border-border bg-card px-3 text-sm text-foreground" /></label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Amount (TZS)<input type="number" min="1" max={WITHDRAWAL_LIMIT_CEILING} step="1" value={tier.amount_tzs} onChange={(event) => setWithdrawTiers((items) => items.map((item, i) => i === index ? { ...item, amount_tzs: Number(event.target.value) } : item))} required className="min-h-10 rounded-lg border border-border bg-card px-3 text-sm text-foreground" /></label>
            <button type="button" disabled={withdrawTiers.length <= 1} onClick={() => setWithdrawTiers((items) => items.filter((_, i) => i !== index))} className="min-h-10 self-end rounded-lg border border-border px-3 text-sm font-bold text-destructive disabled:opacity-40">Futa</button>
          </div>)}</div>
          <button type="submit" disabled={withdrawBusy || isLoading} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{withdrawBusy ? 'Inahifadhi…' : 'Hifadhi mipangilio ya Withdrawal'}</button>
        </form>
        {withdrawStatus && <p role="status" aria-live="polite" className="mt-3 rounded-lg border border-border bg-background p-3 text-sm">{withdrawStatus}</p>}
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Milio ya Aviator</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Pakia faili la sauti (MP3, WAV, OGG, M4A; hadi MB 3). Bila faili, mchezo hutumia milio ya ndani iliyotengenezwa. Wachezaji wanaweza kuwasha au kuzima sauti kwenye mchezo.</p>
        <div className="mt-5 flex flex-col gap-5">
          {(['fly', 'crash'] as const).map((kind) => (
            <SoundSlot key={kind} kind={kind} url={data?.aviator_sounds[`${kind}_url`] ?? null} onChanged={() => mutate()} />
          ))}
        </div>
      </section>
    </div>
  )
}

function SoundSlot({ kind, url, onChanged }: { kind: SoundKind; url: string | null; onChanged: () => Promise<unknown> }) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const inputId = `sound-${kind}`

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    const formElement = event.currentTarget
    setBusy(true)
    setMessage('')
    try {
      const form = new FormData()
      form.append('kind', kind)
      form.append('file', file)
      const response = await fetch('/api/admin/settings', { method: 'POST', body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Faili halikupakiwa.')
      setFile(null)
      formElement.reset()
      setMessage('Mlio mpya umehifadhiwa.')
      await onChanged()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Faili halikupakiwa.')
    } finally {
      setBusy(false)
    }
  }

  async function reset() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetSound: kind }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Mlio haukurejeshwa.')
      setMessage('Imerudi kwenye mlio wa ndani.')
      await onChanged()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Mlio haukurejeshwa.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="rounded-lg border border-border bg-background p-4">
      <div className="flex items-start gap-3">
        <Music className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="font-black">{SOUND_LABELS[kind].title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{SOUND_LABELS[kind].hint}</p>
        </div>
      </div>
      {url ? (
        <div className="mt-3 flex flex-col gap-2">
          <audio controls preload="none" src={url} className="w-full">
            <track kind="captions" />
          </audio>
          <button type="button" onClick={reset} disabled={busy} className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-60">
            <RotateCcw className="size-4" aria-hidden="true" /> Tumia mlio wa ndani
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Inatumia mlio wa ndani (default).</p>
      )}
      <form onSubmit={upload} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor={inputId} className="sr-only">Chagua faili la {SOUND_LABELS[kind].title.toLowerCase()}</label>
        <input id={inputId} type="file" accept="audio/*" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="min-w-0 flex-1 text-sm file:mr-3 file:rounded-lg file:border file:border-border file:bg-card file:px-3 file:py-2 file:text-sm file:font-bold" />
        <button type="submit" disabled={!file || busy} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">
          <Upload className="size-4" aria-hidden="true" /> {busy ? 'Inapakia…' : 'Pakia'}
        </button>
      </form>
      {message && <p role="status" aria-live="polite" className="mt-2 text-sm">{message}</p>}
    </article>
  )
}
