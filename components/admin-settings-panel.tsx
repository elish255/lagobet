'use client'

import { FormEvent, useEffect, useState } from 'react'
import useSWR from 'swr'
import { Music, RotateCcw, Upload } from 'lucide-react'
import AdminBetLimitsCard from '@/components/admin-bet-limits-card'
import { DEPOSIT_LIMIT_CEILING, DEPOSIT_LIMIT_FLOOR, fetchPublicSettings, type DepositProvider, type PublicSettings, type SoundKind } from '@/lib/settings'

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
  const [depositProvider, setDepositProvider] = useState<DepositProvider>('splashpay')
  const [providerBusy, setProviderBusy] = useState(false)
  const [providerMessage, setProviderMessage] = useState('')
  const [stages, setStages] = useState({ premium: { label: 'PREMIUM', amount_tzs: '0' }, vip: { label: 'VIP', amount_tzs: '0' }, tax: { label: 'TAX', amount_tzs: '0' } })
  const [stagesBusy, setStagesBusy] = useState(false)
  const [stagesMessage, setStagesMessage] = useState('')

  useEffect(() => {
    if (!data) return
    setMin((current) => current || String(data.deposit.min_tzs))
    setMax((current) => current || String(data.deposit.max_tzs))
    setDepositProvider(data.deposit_provider)
    setStages((current) => ({
      premium: current.premium.amount_tzs !== '0' ? current.premium : { label: data.withdrawal_stages?.premium.label ?? 'PREMIUM', amount_tzs: String(data.withdrawal_stages?.premium.amount_tzs ?? 0) },
      vip: current.vip.amount_tzs !== '0' ? current.vip : { label: data.withdrawal_stages?.vip.label ?? 'VIP', amount_tzs: String(data.withdrawal_stages?.vip.amount_tzs ?? 0) },
      tax: current.tax.amount_tzs !== '0' ? current.tax : { label: data.withdrawal_stages?.tax.label ?? 'TAX', amount_tzs: String(data.withdrawal_stages?.tax.amount_tzs ?? 0) },
    }))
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

  async function saveProvider(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProviderBusy(true)
    setProviderMessage('')
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ depositProvider }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Provider haikuhifadhiwa.')
      const providerLabel = depositProvider === 'noripesa' ? 'Noripesa' : depositProvider === 'splashpay' ? 'SplashPay' : 'SettloPay'
      setProviderMessage(`Imehifadhiwa. Deposit mpya na malipo ya ada ya withdrawal zitatumwa ${providerLabel}.`)
      await mutate()
    } catch (error) {
      setProviderMessage(error instanceof Error ? error.message : 'Provider haikuhifadhiwa.')
    } finally {
      setProviderBusy(false)
    }
  }

  async function saveStages(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStagesBusy(true)
    setStagesMessage('')
    try {
      const response = await fetch('/api/admin/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ withdrawalStages: {
        premium: { label: stages.premium.label, amount_tzs: Number(stages.premium.amount_tzs) },
        vip: { label: stages.vip.label, amount_tzs: Number(stages.vip.amount_tzs) },
        tax: { label: stages.tax.label, amount_tzs: Number(stages.tax.amount_tzs) },
      } }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Viwango havikuhifadhiwa.')
      setStagesMessage('Viwango vimehifadhiwa na sasa vinaonekana kwa watumiaji.')
      await mutate()
    } catch (error) { setStagesMessage(error instanceof Error ? error.message : 'Viwango havikuhifadhiwa.') }
    finally { setStagesBusy(false) }
  }

  const minValue = Number(min)

  return (
    <div className="grid max-w-5xl gap-5 lg:grid-cols-2">
      <AdminBetLimitsCard />
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Provider ya malipo</h2>
  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Chagua gateway ya deposit mpya na ada ya withdrawal. Malipo ambayo tayari yameanzishwa yataendelea kufuatiliwa kupitia provider iliyotumika wakati huo.</p>
  {depositProvider === 'settlopay' && <p role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive">SettloPay hutumia live API pekee. Miamala mipya inaweza kusogeza fedha halisi; hakuna sandbox.</p>}
  <form className="mt-5 flex flex-col gap-4" onSubmit={saveProvider}>
          <label className="flex flex-col gap-2 text-sm font-semibold" htmlFor="deposit-provider">Provider ya deposit na ada ya withdrawal
            <select id="deposit-provider" value={depositProvider} onChange={(event) => setDepositProvider(event.target.value as DepositProvider)} disabled={isLoading || providerBusy} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm">
              <option value="noripesa">Noripesa</option>
              <option value="splashpay">SplashPay</option>
              <option value="settlopay">SettloPay</option>
            </select>
          </label>
          <button type="submit" disabled={providerBusy || isLoading} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{providerBusy ? 'Inahifadhi…' : 'Hifadhi provider'}</button>
        </form>
        {providerMessage && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{providerMessage}</p>}
      </section>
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

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Mipangilio ya Withdrawal</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Weka majina na kiasi cha viwango vinavyoonyeshwa kwa mtumiaji kwenye ukurasa wa kutoa fedha. Kiasi hiki ni taarifa ya gharama tu; hakikatwi moja kwa moja wala hakizuii mtumiaji kutoa fedha.</p>
        <form className="mt-5 flex flex-col gap-4" onSubmit={saveStages}>
          {(['premium', 'vip', 'tax'] as const).map((key) => (
            <div key={key} className="grid gap-3 rounded-lg border border-border bg-background p-3 sm:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm font-semibold">
                Jina la kiwango
                <input type="text" required maxLength={32} value={stages[key].label} onChange={(event) => setStages((current) => ({ ...current, [key]: { ...current[key], label: event.target.value } }))} disabled={isLoading || stagesBusy} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm" />
              </label>
              <label className="flex flex-col gap-2 text-sm font-semibold">
                Kiasi (TZS)
                <input type="number" required min={0} max={50000000} step="1" inputMode="numeric" value={stages[key].amount_tzs} onChange={(event) => setStages((current) => ({ ...current, [key]: { ...current[key], amount_tzs: event.target.value } }))} disabled={isLoading || stagesBusy} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm" />
              </label>
            </div>
          ))}
          <button type="submit" disabled={stagesBusy || isLoading} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{stagesBusy ? 'Inahifadhi…' : 'Hifadhi mipangilio ya Withdrawal'}</button>
        </form>
        {stagesMessage && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{stagesMessage}</p>}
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
