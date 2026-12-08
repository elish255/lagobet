'use client'

import { useState, type FormEvent } from 'react'
import { useLiveScores } from '@/components/use-live-scores'
import type { LiveScoreRow } from '@/lib/live-scores'

export default function AdminLiveScorePanel() {
  const { data, error, isLoading, mutate } = useLiveScores(true)
  const events = data?.events ?? []

  return (
    <section aria-labelledby="live-score-heading" className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h2 id="live-score-heading" className="text-xl font-black">Scores za mechi za live</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Badilisha goli na dakika ya mechi inayocheza sasa. Mabadiliko yanaonekana kwa watumiaji ndani ya sekunde chache.</p>

      {error && <p role="alert" className="mt-4 rounded-lg border border-border p-3 text-sm font-semibold text-foreground">Imeshindikana kupakia mechi za live.</p>}
      {isLoading && <p className="mt-4 text-sm text-muted-foreground">Inapakia…</p>}
      {!isLoading && !error && events.length === 0 && <p className="mt-4 text-sm text-muted-foreground">Hakuna mechi za live kwa sasa.</p>}

      <div className="mt-5 grid gap-3">
        {events.map((event) => <LiveScoreEditor key={event.id} event={event} onChanged={() => mutate()} />)}
      </div>
    </section>
  )
}

function LiveScoreEditor({ event, onChanged }: { event: LiveScoreRow; onChanged: () => Promise<unknown> }) {
  const [homeInput, setHomeInput] = useState(event.home_score != null ? String(event.home_score) : '')
  const [awayInput, setAwayInput] = useState(event.away_score != null ? String(event.away_score) : '')
  const [minuteInput, setMinuteInput] = useState(event.minute != null ? String(event.minute) : '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function send(body: Record<string, unknown>, successMessage: string) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/live-score', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: event.id, ...body }),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Imeshindikana kuhifadhi.')
        return
      }
      setMessage(successMessage)
      await onChanged()
    } catch {
      setMessage('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  function save(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    if (homeInput.trim() === '' || awayInput.trim() === '') {
      setMessage('Weka goli la timu zote mbili.')
      return
    }
    send(
      {
        homeScore: Number(homeInput),
        awayScore: Number(awayInput),
        minute: minuteInput.trim() === '' ? null : Number(minuteInput),
      },
      'Scores zimehifadhiwa.',
    )
  }

  return (
    <article className="rounded-lg border border-border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{event.competition}</p>
          <p className="mt-1 font-bold text-balance">{event.home_team} dhidi ya {event.away_team}</p>
        </div>
        {event.has_override
          ? <span className="shrink-0 rounded-md bg-primary/15 px-2 py-1 text-xs font-black text-primary">Score ya admin</span>
          : <span className="shrink-0 rounded-md border border-border px-2 py-1 text-xs font-bold text-muted-foreground">Data ya moja kwa moja</span>}
      </div>

      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_6rem_auto] sm:items-end">
        <label className="grid gap-1 text-xs font-bold text-muted-foreground">
          {event.home_team}
          <input type="number" inputMode="numeric" min={0} max={99} step={1} value={homeInput} onChange={(changeEvent) => setHomeInput(changeEvent.target.value)} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-bold text-foreground" />
        </label>
        <label className="grid gap-1 text-xs font-bold text-muted-foreground">
          {event.away_team}
          <input type="number" inputMode="numeric" min={0} max={99} step={1} value={awayInput} onChange={(changeEvent) => setAwayInput(changeEvent.target.value)} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-bold text-foreground" />
        </label>
        <label className="grid gap-1 text-xs font-bold text-muted-foreground">
          Dakika
          <input type="number" inputMode="numeric" min={0} max={130} step={1} value={minuteInput} onChange={(changeEvent) => setMinuteInput(changeEvent.target.value)} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-bold text-foreground" />
        </label>
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className="min-h-11 flex-1 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110 disabled:opacity-60">Hifadhi</button>
          {event.has_override && <button type="button" onClick={() => send({ clear: true }, 'Score imerudishwa kwenye data ya moja kwa moja.')} disabled={busy} className="min-h-11 rounded-lg border border-border px-3 text-sm font-bold text-foreground transition hover:bg-card disabled:opacity-60">Rudisha</button>}
        </div>
      </form>
      {message && <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}
    </article>
  )
}
