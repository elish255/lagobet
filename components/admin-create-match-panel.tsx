'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { CalendarPlus, RefreshCw } from 'lucide-react'

type Match = {
  id: string; home_team: string; away_team: string; competition: string; starts_at: string
  first_half_home: number; first_half_away: number; goal_team: string | null; goal_minute: number | null
  full_time_home: number; full_time_away: number; status: string
}
const inputClass = 'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground'
const labelClass = 'grid gap-1.5 text-xs font-bold text-muted-foreground'

export default function AdminCreateMatchPanel() {
  const [matches, setMatches] = useState<Match[]>([])
  const [matchCount, setMatchCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [home, setHome] = useState('')
  const [away, setAway] = useState('')
  const [competition, setCompetition] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [fhHome, setFhHome] = useState('0')
  const [fhAway, setFhAway] = useState('0')
  const [goalTeam, setGoalTeam] = useState('home')
  const [goalMinute, setGoalMinute] = useState('')
  const [ftHome, setFtHome] = useState('0')
  const [ftAway, setFtAway] = useState('0')

  async function load() {
    setLoading(true)
    try {
      const response = await fetch('/api/admin/simulated-matches', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Mechi hazikupatikana.')
      setMatches(result.matches ?? [])
      setMatchCount(Number.isInteger(result.count) ? result.count : (result.matches ?? []).length)
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Imeshindikana kupakia mechi.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/admin/simulated-matches', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          homeTeam: home, awayTeam: away, competition,
          startsAt: new Date(`${date}T${time}:00`).toISOString(),
          firstHalf: { home: Number(fhHome), away: Number(fhAway) },
          goalTeam: goalMinute ? goalTeam : null, goalMinute: goalMinute ? Number(goalMinute) : null,
          fullTime: { home: Number(ftHome), away: Number(ftAway) },
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Mechi haikuhifadhiwa.')
      setNotice('Mechi ya majaribio imehifadhiwa.')
      setHome(''); setAway(''); setCompetition(''); setDate(''); setTime(''); setGoalMinute('')
      await load()
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Mtandao haupatikani.') }
    finally { setBusy(false) }
  }

  return <div className="grid gap-5">
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-2 text-primary"><CalendarPlus /><span className="text-xs font-black uppercase tracking-[0.14em]">Usimamizi wa mechi</span></div>
      <h2 className="mt-2 text-xl font-black">Create Match</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Unda mechi ya majaribio yenye ratiba na matokeo ya mfano. Mechi hizi zimetenganishwa na dau za fedha halisi.</p>
      <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm font-semibold text-amber-800">SIMULATED MATCH — haitumiki kwenye betting ya fedha halisi wala settlement ya wallet.</div>
      <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Home Team<input required maxLength={100} value={home} onChange={e => setHome(e.target.value)} placeholder="Jina la timu ya nyumbani" className={inputClass}/></label>
        <label className={labelClass}>Away Team<input required maxLength={100} value={away} onChange={e => setAway(e.target.value)} placeholder="Jina la timu ya ugenini" className={inputClass}/></label>
        <label className={labelClass}>Competition / League<input value={competition} onChange={e => setCompetition(e.target.value)} placeholder="Mechi za majaribio" className={inputClass}/></label>
        <label className={labelClass}>Match Date<input required type="date" min={new Date().toISOString().slice(0,10)} value={date} onChange={e => setDate(e.target.value)} className={inputClass}/></label>
        <label className={labelClass}>Kick-off Time (EAT)<input required type="time" value={time} onChange={e => setTime(e.target.value)} className={inputClass}/></label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>First Half – Home<input required type="number" min="0" max="99" value={fhHome} onChange={e => setFhHome(e.target.value)} className={inputClass}/></label>
          <label className={labelClass}>First Half – Away<input required type="number" min="0" max="99" value={fhAway} onChange={e => setFhAway(e.target.value)} className={inputClass}/></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>Goal Team<select value={goalTeam} onChange={e => setGoalTeam(e.target.value)} className={inputClass}><option value="home">Home Team</option><option value="away">Away Team</option></select></label>
          <label className={labelClass}>Goal Minute (1–45)<input type="number" min="1" max="45" value={goalMinute} onChange={e => setGoalMinute(e.target.value)} placeholder="Optional" className={inputClass}/></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>Full Time – Home<input required type="number" min="0" max="99" value={ftHome} onChange={e => setFtHome(e.target.value)} className={inputClass}/></label>
          <label className={labelClass}>Full Time – Away<input required type="number" min="0" max="99" value={ftAway} onChange={e => setFtAway(e.target.value)} className={inputClass}/></label>
        </div>
        <div className="sm:col-span-2"><button disabled={busy} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-black text-primary-foreground disabled:opacity-60">{busy ? 'Inahifadhi…' : 'Save Match'}</button></div>
      </form>
      {notice && <p role="status" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">{notice}</p>}
    </section>
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black">Mechi zilizoundwa ({matchCount.toLocaleString('sw-TZ')})</h2><button onClick={() => void load()} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-bold"><RefreshCw className="size-4"/>Refresh</button></div>
      {loading ? <p className="mt-4 text-sm text-muted-foreground">Inapakia…</p> : matches.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Bado hakuna mechi zilizoundwa.</p> : <div className="mt-4 grid gap-3">{matches.map(m => <article key={m.id} className="rounded-lg border border-border bg-background p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{m.home_team} vs {m.away_team}</strong><span className="rounded-full bg-amber-500/10 px-2 py-1 text-xs font-black text-amber-800">SIMULATED</span></div><p className="mt-1 text-xs text-muted-foreground">{m.competition} · {new Date(m.starts_at).toLocaleString('sw-TZ',{timeZone:'Africa/Dar_es_Salaam'})}</p><p className="mt-2 text-sm">HT {m.first_half_home}–{m.first_half_away} · FT {m.full_time_home}–{m.full_time_away}</p></article>)}</div>}
    </section>
  </div>
}
