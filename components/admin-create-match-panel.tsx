'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarPlus, Search } from 'lucide-react'
import type { AdminMarketEvent } from '@/components/admin-dashboard'

const inputClass = 'min-h-12 w-full rounded-lg border border-border bg-white px-4 text-base font-medium text-slate-900 shadow-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100'
const labelClass = 'grid gap-1.5 text-sm font-bold text-slate-800'

export default function AdminCreateMatchPanel({ events }: { events: AdminMarketEvent[] }) {
  const [search, setSearch] = useState('')
  const [home, setHome] = useState('')
  const [away, setAway] = useState('')
  const [league, setLeague] = useState('')
  const [kickoff, setKickoff] = useState('')
  const [mode, setMode] = useState<'automatic' | 'manual'>('automatic')
  const [profile, setProfile] = useState('even')
  const [oddHome, setOddHome] = useState('2.26')
  const [oddDraw, setOddDraw] = useState('3.48')
  const [oddAway, setOddAway] = useState('2.94')
  const [plannedHalftimeHome, setPlannedHalftimeHome] = useState('')
  const [plannedHalftimeAway, setPlannedHalftimeAway] = useState('')
  const [plannedHome, setPlannedHome] = useState('')
  const [plannedAway, setPlannedAway] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const router = useRouter()

  const filtered = events.filter((event) => `${event.competition} ${event.home_team} ${event.away_team}`.toLowerCase().includes(search.trim().toLowerCase()))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/admin/events/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competition: league, homeTeam: home, awayTeam: away, startsAt: new Date(kickoff).toISOString(), oddsMode: mode, oddsProfile: profile, odds: { home: Number(oddHome), draw: Number(oddDraw), away: Number(oddAway) }, plannedHomeScore: plannedHome === '' ? null : Number(plannedHome), plannedAwayScore: plannedAway === '' ? null : Number(plannedAway), plannedHalftimeHomeScore: plannedHalftimeHome === '' ? null : Number(plannedHalftimeHome), plannedHalftimeAwayScore: plannedHalftimeAway === '' ? null : Number(plannedHalftimeAway) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Mechi haikuhifadhiwa.')
      setNotice(`Mechi imeongezwa kwa mafanikio. Masoko ${result.marketCount} yamezalishwa na sasa inaonekana kwa wateja.`)
      setHome(''); setAway(''); setLeague(''); setKickoff(''); setPlannedHalftimeHome(''); setPlannedHalftimeAway(''); setPlannedHome(''); setPlannedAway('')
      router.refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Mtandao haupatikani.') }
    finally { setBusy(false) }
  }

  return <div className="grid gap-5">
    <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm sm:p-6">
      <div className="flex items-center gap-2 text-red-600"><CalendarPlus /><span className="text-xs font-black uppercase tracking-wider">Matches & Odds</span></div>
      <h2 className="mt-2 text-2xl font-black text-slate-900">MATCHES &amp; ODDS</h2>
      <form onSubmit={save} className="mt-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="grid gap-3">
          <label className={labelClass}>League<input required maxLength={120} value={league} onChange={e => setLeague(e.target.value)} placeholder="League (e.g. NBC Premier League)" className={inputClass}/></label>
          <label className={labelClass}>Home team<input required maxLength={100} value={home} onChange={e => setHome(e.target.value)} placeholder="Home team" className={inputClass}/></label>
          <label className={labelClass}>Away team<input required maxLength={100} value={away} onChange={e => setAway(e.target.value)} placeholder="Away team" className={inputClass}/></label>
          <label className={labelClass}>Kick-off (EAT)<input required type="datetime-local" value={kickoff} onChange={e => setKickoff(e.target.value)} className={`${inputClass} ${!kickoff ? 'border-red-300' : ''}`}/></label>
        </div>
        <fieldset className="mt-4"><legend className="mb-2 text-sm font-black text-slate-900">Odds</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-slate-800">
            <label className="flex items-center gap-2"><input type="radio" checked={mode === 'automatic'} onChange={() => setMode('automatic')} /> Automatic</label>
            <label className="flex items-center gap-2"><input type="radio" checked={mode === 'manual'} onChange={() => setMode('manual')} /> I type the 1X2</label>
          </div>
          {mode === 'automatic' ? <div className="mt-3 max-w-sm"><label className={labelClass}>Odds profile<select value={profile} onChange={e => setProfile(e.target.value)} className={inputClass}><option value="even">Even game</option><option value="home">Home favourite</option><option value="away">Away favourite</option></select></label><p className="mt-2 text-sm text-slate-600">Odds za 1X2 na masoko mengine, ikiwemo Correct Score, zitazalishwa kiotomatiki.</p></div> : <div className="mt-3 grid grid-cols-3 gap-2"><label className={labelClass}>1<input type="number" min="1.01" max="1000" step="0.01" required value={oddHome} onChange={e => setOddHome(e.target.value)} className={inputClass}/></label><label className={labelClass}>X<input type="number" min="1.01" max="1000" step="0.01" required value={oddDraw} onChange={e => setOddDraw(e.target.value)} className={inputClass}/></label><label className={labelClass}>2<input type="number" min="1.01" max="1000" step="0.01" required value={oddAway} onChange={e => setOddAway(e.target.value)} className={inputClass}/></label></div>}
        </fieldset>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">Masoko yanayozalishwa: 1X2, Double Chance, Over/Under, BTTS, Draw No Bet, Handicap, Team Totals na Correct Score pamoja na masoko mengine yanayoungwa mkono na mfumo. Correct Score huonyesha matokeo ya mabao 0–10 kwa kila timu; odds huhesabiwa kwa uwezekano wa kila score na kikomo cha juu ni 99,999.99.</p>
        <fieldset className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <legend className="px-1 text-sm font-black text-slate-900">Matokeo yaliyopangwa (hiari)</legend>
          <p className="text-sm leading-relaxed text-slate-600">Weka mabao ya mapumziko na matokeo ya mwisho. Mechi itaendelea live hadi dakika 90, kisha dau litahesabiwa kiotomatiki.</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className={labelClass}>First Half – Home<input aria-label="First half home goals" type="number" min="0" max="20" step="1" inputMode="numeric" value={plannedHalftimeHome} onChange={e => setPlannedHalftimeHome(e.target.value)} className={inputClass} /></label>
            <label className={labelClass}>First Half – Away<input aria-label="First half away goals" type="number" min="0" max="20" step="1" inputMode="numeric" value={plannedHalftimeAway} onChange={e => setPlannedHalftimeAway(e.target.value)} className={inputClass} /></label>
            <label className={labelClass}>Full Time – Home<input aria-label="Full time home goals" type="number" min="0" max="20" step="1" inputMode="numeric" value={plannedHome} onChange={e => setPlannedHome(e.target.value)} className={inputClass} /></label>
            <label className={labelClass}>Full Time – Away<input aria-label="Full time away goals" type="number" min="0" max="20" step="1" inputMode="numeric" value={plannedAway} onChange={e => setPlannedAway(e.target.value)} className={inputClass} /></label>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">Matokeo ya kipindi cha kwanza hayawezi kuwa juu kuliko matokeo ya mwisho.</p>
        </fieldset>
        <button disabled={busy} className="mt-5 min-h-12 w-full rounded-lg bg-red-600 px-5 text-base font-black text-white shadow-sm hover:bg-red-700 disabled:opacity-60">{busy ? 'Inaongeza mechi…' : 'Add match'}</button>
        {notice && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-800">{notice}</p>}
      </form>
    </section>
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-black text-slate-900">Mechi zilizo wazi kwa dau</h2><label className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Filter" className="min-h-11 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm"/></label></div>
      <div className="mt-4 grid gap-3">{filtered.map(event => <article key={event.id} className="rounded-lg border border-slate-200 p-4"><strong className="text-slate-900">{event.home_team} vs {event.away_team}</strong><p className="mt-1 text-sm text-slate-600">{event.competition} · {new Date(event.starts_at).toLocaleString('en-GB', { timeZone: 'Africa/Dar_es_Salaam' })}</p><p className="mt-2 text-xs font-bold text-slate-600">{event.odds_markets.length} selections across available markets</p>{event.planned_home_score != null && event.planned_away_score != null && <p className="mt-2 text-xs font-bold text-emerald-700">{event.planned_halftime_home_score != null && event.planned_halftime_away_score != null ? `HT ${event.planned_halftime_home_score}-${event.planned_halftime_away_score} · ` : ''}FT {event.planned_home_score}-{event.planned_away_score} · admin must sync results manually after 90 minutes</p>}</article>)}{filtered.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Hakuna mechi zilizo wazi.</p>}</div>
    </section>
  </div>
}
