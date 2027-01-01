'use client'

import { FormEvent, useState } from 'react'
import useSWR from 'swr'
import { DEFAULT_JACKPOT_STAKE, JACKPOT_PICKS, type JackpotPick } from '@/lib/jackpot'
import type { AdminJackpot, AdminJackpotFeed } from '@/app/api/admin/jackpots/route'

const money = (amount: number) => `TZS ${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
const kickoff = (value: string) => new Date(value).toLocaleString('sw-TZ', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' })
const STATUS_LABEL: Record<AdminJackpot['status'], string> = { open: 'Wazi', settled: 'Imesettle', cancelled: 'Imefutwa' }

async function fetchFeed(url: string): Promise<AdminJackpotFeed> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Jackpot hazipatikani.')
  return response.json()
}

async function send(method: 'POST' | 'PATCH', body: unknown) {
  const response = await fetch('/api/admin/jackpots', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Imeshindikana.')
  return result
}

export default function AdminJackpotPanel() {
  const { data, mutate, isLoading, error } = useSWR<AdminJackpotFeed>('/api/admin/jackpots', fetchFeed)
  const [title, setTitle] = useState('Jackpot ya wiki')
  const [stake, setStake] = useState(String(DEFAULT_JACKPOT_STAKE))
  const [prize, setPrize] = useState('10000000')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : current.length >= 20 ? current : [...current, id]))
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await send('POST', { title, stake: Number(stake), prize: Number(prize), eventIds: selected })
      setSelected([])
      setMessage('Jackpot imeundwa na sasa inaonekana kwa watumiaji.')
      await mutate()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Jackpot haikuundwa.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid max-w-6xl gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Unda jackpot mpya</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Chagua mechi 3 hadi 20 za soka. Jackpot inafungwa yenyewe mechi ya kwanza inapoanza. Mtumiaji anachagua 1, X au 2 kwa kila mechi na dau linakatwa kwenye pochi yake.</p>
        <form onSubmit={create} className="mt-5 flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm font-semibold">Jina la jackpot
            <input value={title} onChange={(event) => setTitle(event.target.value)} required minLength={3} maxLength={80} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm font-semibold">Dau kwa tiketi (TZS)
              <input type="number" inputMode="numeric" min={100} max={1000000} step={1} required value={stake} onChange={(event) => setStake(event.target.value)} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" />
            </label>
            <label className="flex flex-col gap-2 text-sm font-semibold">Zawadi kuu (TZS)
              <input type="number" inputMode="numeric" min={1} max={1000000000} step={1} required value={prize} onChange={(event) => setPrize(event.target.value)} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" />
            </label>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold">Mechi zilizochaguliwa: <span className="tabular-nums">{selected.length}</span>/20</legend>
            <div className="mt-2 max-h-80 overflow-y-auto rounded-lg border border-border">
              {isLoading && <p className="p-3 text-sm text-muted-foreground">Inapakia mechi…</p>}
              {error && <p className="p-3 text-sm text-muted-foreground">{error.message}</p>}
              {data?.candidates.length === 0 && <p className="p-3 text-sm text-muted-foreground">Hakuna mechi za soka zijazo kwa sasa.</p>}
              {data?.candidates.map((match) => (
                <label key={match.id} className="flex cursor-pointer items-center gap-3 border-b border-border p-3 text-sm last:border-b-0 hover:bg-background">
                  <input type="checkbox" checked={selected.includes(match.id)} onChange={() => toggle(match.id)} className="size-4 accent-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{match.home_team} vs {match.away_team}</span>
                    <span className="block truncate text-xs text-muted-foreground">{match.competition} · {kickoff(match.starts_at)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" disabled={busy || selected.length < 3} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-50">{busy ? 'Inaunda…' : 'Unda jackpot'}</button>
          {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
        </form>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-black">Jackpot zilizopo</h2>
        {data?.jackpots.length === 0 && <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">Bado hakuna jackpot. Unda ya kwanza upande wa kushoto.</p>}
        {data?.jackpots.map((jackpot) => <JackpotCard key={jackpot.id} jackpot={jackpot} onChanged={() => mutate()} />)}
      </section>
    </div>
  )
}

function JackpotCard({ jackpot, onChanged }: { jackpot: AdminJackpot; onChanged: () => void }) {
  const [results, setResults] = useState<Record<string, JackpotPick>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const selectedResults = jackpot.matches.filter((match) => Boolean(results[match.id])).length
  const complete = selectedResults === jackpot.matches.length

  async function act(action: 'settle' | 'cancel') {
    if (action === 'settle' && !complete) {
      setMessage(`Chagua matokeo kwa mechi zote kwanza (${selectedResults}/${jackpot.matches.length}).`)
      return
    }
    if (action === 'cancel' && !window.confirm('Futa jackpot hii na urudishe dau kwa wachezaji wote?')) return
    if (action === 'settle' && !window.confirm('Thibitisha matokeo haya? Washindi watalipwa mara moja na hili haliwezi kurudishwa.')) return
    setBusy(true)
    setMessage('')
    try {
      const result = await send('PATCH', { id: jackpot.id, action, results: action === 'settle' ? results : undefined })
      setMessage(action === 'cancel' ? `Imefutwa. Tiketi ${result.refunded} zimerejeshewa dau.` : `Imesettle. Washindi: ${result.settlement.winners}${result.settlement.winners ? `, kila mmoja ${money(result.settlement.share_tzs)}` : ''}.`)
      onChanged()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Imeshindikana.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-black">{jackpot.title}</h3>
          <p className="text-sm text-muted-foreground">Zawadi {money(jackpot.prize_tzs)} · dau {money(jackpot.stake_tzs)} · tiketi {jackpot.entries_count} · inafungwa {kickoff(jackpot.closes_at)}</p>
        </div>
        <span className="rounded-full bg-background px-2.5 py-1 text-xs font-bold">{STATUS_LABEL[jackpot.status]}{jackpot.status === 'settled' ? ` · washindi ${jackpot.winners_count ?? 0}` : ''}</span>
      </div>
      <ol className="mt-4 flex flex-col divide-y divide-border rounded-lg border border-border">
        {jackpot.matches.map((match, index) => (
          <li key={match.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm">
            <span className="min-w-0 flex-1 truncate"><span className="mr-2 tabular-nums text-muted-foreground">{index + 1}.</span>{match.home_team} vs {match.away_team}</span>
            {jackpot.status === 'open' ? (
              <span className="flex gap-1" role="group" aria-label={`Matokeo ya ${match.home_team} dhidi ya ${match.away_team}`}>
                {JACKPOT_PICKS.map((pick) => (
                  <button key={pick} type="button" aria-pressed={results[match.id] === pick} onClick={() => setResults((current) => ({ ...current, [match.id]: pick }))} className={`size-9 rounded-md border text-xs font-black ${results[match.id] === pick ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background'}`}>{pick}</button>
                ))}
              </span>
            ) : (
              <span className="font-mono text-xs font-black">{jackpot.results?.[match.id] ?? '—'}</span>
            )}
          </li>
        ))}
      </ol>
      {jackpot.status === 'open' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => act('settle')} disabled={busy} className="min-h-11 flex-1 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-50">Settle na lipa washindi</button>
          <button type="button" onClick={() => act('cancel')} disabled={busy} className="min-h-11 rounded-lg border border-border px-4 text-sm font-bold disabled:opacity-50">Futa & rudisha dau</button>
        </div>
      )}
      {message && <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}
    </article>
  )
}
