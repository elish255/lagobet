'use client'

import { useMemo, useState } from 'react'
import {
  Activity, CalendarDays, ChevronDown, CircleHelp, Clock3, Flame, House,
  Menu, Search, ShieldCheck, Ticket, Trophy, UserRound, X,
} from 'lucide-react'

type Fixture = {
  id: number
  league: string
  time: string
  home: string
  away: string
  homeCode: string
  awayCode: string
  odds: [string, string, string]
  live?: boolean
  score?: string
}

const fixtures: Fixture[] = [
  { id: 1, league: 'Premier League', time: '18:30', home: 'Arsenal', away: 'Chelsea', homeCode: 'ARS', awayCode: 'CHE', odds: ['2.05', '3.40', '3.65'], live: true, score: '1 — 0' },
  { id: 2, league: 'La Liga', time: '19:00', home: 'Real Madrid', away: 'Getafe', homeCode: 'RMA', awayCode: 'GET', odds: ['1.42', '4.20', '7.50'] },
  { id: 3, league: 'Serie A', time: '20:45', home: 'Inter Milan', away: 'Napoli', homeCode: 'INT', awayCode: 'NAP', odds: ['2.15', '3.10', '3.55'] },
  { id: 4, league: 'UEFA Champions League', time: '21:00', home: 'Bayern Munich', away: 'PSG', homeCode: 'BAY', awayCode: 'PSG', odds: ['2.30', '3.60', '2.90'] },
  { id: 5, league: 'Premier League', time: '21:00', home: 'Liverpool', away: 'Manchester City', homeCode: 'LIV', awayCode: 'MCI', odds: ['2.65', '3.50', '2.50'] },
]

const winners = [
  ['+255 726 829 ×××', '+TZS 2,626,872'],
  ['+255 791 632 ×××', '+TZS 8,756,243'],
  ['+255 754 118 ×××', '+TZS 1,480,021'],
  ['+255 688 307 ×××', '+TZS 3,150,400'],
]

const navItems = [
  { label: 'Nyumbani', icon: House },
  { label: 'Michezo', icon: Trophy },
  { label: 'Live', icon: Activity },
  { label: 'Bet slip', icon: Ticket },
]

export default function LagobetApp() {
  const [activeTab, setActiveTab] = useState('Yote')
  const [activeNav, setActiveNav] = useState('Nyumbani')
  const [selections, setSelections] = useState<{ fixture: Fixture; pick: number }[]>([])
  const [stake, setStake] = useState('1000')
  const [notice, setNotice] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)
  const filteredFixtures = useMemo(() => activeTab === 'Live' ? fixtures.filter((item) => item.live) : fixtures, [activeTab])
  const oddsTotal = selections.reduce((total, item) => total * Number(item.fixture.odds[item.pick]), 1)
  const possibleWin = Number(stake || 0) * oddsTotal

  function toggleSelection(fixture: Fixture, pick: number) {
    setSelections((current) => {
      const exists = current.some((item) => item.fixture.id === fixture.id)
      if (exists) return current.filter((item) => item.fixture.id !== fixture.id)
      return [...current, { fixture, pick }]
    })
  }

  function showNotice(message: string) {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 2600)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-4 md:px-8">
          <button className="flex items-center gap-2 text-left" aria-label="Lagobet home" onClick={() => setActiveNav('Nyumbani')}>
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Trophy size={19} strokeWidth={2.5} /></span>
            <span className="text-xl font-black tracking-tight">LAGO<span className="text-primary">BET</span></span>
          </button>
          <div className="hidden items-center gap-2 text-xs font-semibold text-muted-foreground sm:flex">
            <span className="size-2 rounded-full bg-primary" /> DEMO • BURUDANI TU
          </div>
          <div className="flex items-center gap-2">
            <button aria-label="Tafuta" className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-card hover:text-foreground" onClick={() => showNotice('Utafutaji utapatikana hivi karibuni')}><Search size={19} /></button>
            <button className="hidden rounded-lg border border-border px-4 py-2 text-sm font-bold hover:border-primary sm:block" onClick={() => showNotice('Akaunti za demo hazitumii pesa halisi')}>Ingia</button>
            <button className="rounded-lg bg-primary px-4 py-2.5 text-sm font-black text-primary-foreground hover:brightness-110" onClick={() => showNotice('Karibu Lagobet — toleo la demo')}>Jisajili</button>
            <button className="grid size-10 place-items-center rounded-lg md:hidden" aria-label="Fungua menyu" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </div>
        <nav className={`${mobileMenu ? 'flex' : 'hidden'} mx-auto max-w-[1320px] items-center gap-2 overflow-x-auto border-t border-border px-4 py-2 md:flex md:px-8`} aria-label="Urambazaji mkuu">
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} onClick={() => { setActiveNav(label); setMobileMenu(false); if (label === 'Live') setActiveTab('Live'); if (label === 'Michezo' || label === 'Nyumbani') setActiveTab('Yote') }} className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition-colors ${activeNav === label ? 'bg-card text-primary' : 'text-muted-foreground hover:bg-card hover:text-foreground'}`}>
              <Icon size={17} /> {label}
            </button>
          ))}
          <button onClick={() => showNotice('Casino inakuja hivi karibuni')} className="flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-muted-foreground hover:bg-card hover:text-foreground">♠ Casino</button>
          <span className="ml-auto hidden items-center gap-2 pr-2 text-xs text-muted-foreground lg:flex"><ShieldCheck size={15} className="text-primary" /> Cheza kwa uwajibikaji</span>
        </nav>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 pb-24 pt-5 md:px-8 md:pb-10">
        <section className="relative isolate flex min-h-[230px] overflow-hidden rounded-2xl border border-border bg-card sm:min-h-[290px]" aria-label="Karibu Lagobet">
          <div className="absolute inset-0 -z-20 bg-[url('/images/football-banner.png')] bg-cover bg-[center_38%]" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-background via-background/85 to-background/5" />
          <div className="flex max-w-xl flex-col items-start justify-center px-6 py-8 sm:px-10 sm:py-10">
            <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-background/70 px-3 py-1.5 text-xs font-black uppercase tracking-[0.16em] text-primary"><Flame size={14} /> Msimu wa soka</span>
            <h1 className="max-w-lg text-balance text-3xl font-black leading-tight sm:text-5xl">Mchezo wako.<br /><span className="text-primary">Ushindi wako.</span></h1>
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground sm:text-base">Fuatilia mechi, chagua odds zako na ufurahie msisimko wa mchezo.</p>
            <button onClick={() => { setActiveNav('Michezo'); document.getElementById('matches')?.scrollIntoView({ behavior: 'smooth' }) }} className="mt-5 rounded-lg bg-primary px-5 py-3 text-sm font-black text-primary-foreground transition hover:brightness-110">Angalia michezo <span aria-hidden="true">→</span></button>
          </div>
          <div className="absolute bottom-4 right-5 hidden items-center gap-1.5 sm:flex" aria-label="Slide 1 kati ya 3"><span className="h-1.5 w-7 rounded-full bg-primary" /><span className="size-1.5 rounded-full bg-foreground/40" /><span className="size-1.5 rounded-full bg-foreground/40" /></div>
        </section>

        <section className="mt-7" aria-labelledby="winners-heading">
          <div className="mb-3 flex items-center justify-between"><h2 id="winners-heading" className="text-sm font-black uppercase tracking-wider">Washindi wa hivi karibuni</h2><button className="text-xs font-bold text-primary">Tazama wote</button></div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {winners.map(([name, amount]) => <article key={name} className="min-w-[220px] flex-1 rounded-xl border border-border bg-card px-4 py-3"><div className="flex items-center justify-between"><span className="text-xs font-medium text-muted-foreground">{name}</span><Trophy size={15} className="text-primary" /></div><p className="mt-2 text-sm font-black text-primary">{amount}</p><p className="mt-1 text-[11px] text-muted-foreground">Saa 2 zilizopita</p></article>)}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">Takwimu za mfano kwa madhumuni ya demo.</p>
        </section>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section id="matches" aria-labelledby="matches-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div><div className="flex items-center gap-2"><h2 id="matches-heading" className="text-lg font-black">Michezo ya leo</h2><span className="rounded-full bg-primary/15 px-2 py-1 text-[10px] font-black text-primary">{filteredFixtures.length} MECHI</span></div><p className="mt-1 text-xs text-muted-foreground">Odds za mfano • Matokeo yanaweza kubadilika</p></div>
              <button className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground"><CalendarDays size={15} /> Leo <ChevronDown size={14} /></button>
            </div>
            <div className="mb-3 flex gap-2 overflow-x-auto">
              {['Yote', 'Live', 'Premier League', 'Champions League'].map((tab) => <button key={tab} onClick={() => setActiveTab(tab === 'Live' ? 'Live' : 'Yote')} className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold ${activeTab === tab ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground hover:text-foreground'}`}>{tab === 'Live' && <span className="mr-1.5 inline-block size-1.5 rounded-full bg-current" />}{tab}</button>)}
            </div>
            <div className="space-y-3">
              {filteredFixtures.map((fixture) => (
                <article key={fixture.id} className="rounded-xl border border-border bg-card p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3 text-xs"><div className="flex items-center gap-2 text-muted-foreground"><Trophy size={14} className="text-primary" />{fixture.league}{fixture.live && <span className="rounded bg-destructive/15 px-2 py-0.5 text-[10px] font-black text-destructive">LIVE {fixture.score}</span>}</div><div className="flex items-center gap-1.5 text-muted-foreground"><Clock3 size={13} />{fixture.live ? 'Inaendelea' : fixture.time}</div></div>
                  <div className="grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(56px,88px))] items-center gap-2 sm:gap-3">
                    <div className="space-y-2"><div className="flex items-center gap-2 text-sm font-bold"><span className="grid size-7 place-items-center rounded-md bg-background text-[9px] font-black text-primary">{fixture.homeCode}</span>{fixture.home}</div><div className="flex items-center gap-2 text-sm font-bold"><span className="grid size-7 place-items-center rounded-md bg-background text-[9px] font-black text-muted-foreground">{fixture.awayCode}</span>{fixture.away}</div></div>
                    {['1', 'X', '2'].map((pick, index) => { const selected = selections.some((item) => item.fixture.id === fixture.id && item.pick === index); return <button key={pick} aria-label={`${fixture.home} ${pick} ${fixture.away}, odds ${fixture.odds[index]}`} aria-pressed={selected} onClick={() => toggleSelection(fixture, index)} className={`flex min-h-[62px] flex-col items-center justify-center gap-1 rounded-lg border text-xs transition ${selected ? 'border-primary bg-primary/15 text-primary' : 'border-transparent bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground'}`}><span className="font-bold">{pick}</span><span className={`font-black ${selected ? 'text-primary' : 'text-foreground'}`}>{fixture.odds[index]}</span></button> })}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <aside className="sticky top-32 hidden overflow-hidden rounded-xl border border-border bg-card lg:block" aria-label="Bet slip ya demo">
            <div className="flex items-center justify-between border-b border-border px-4 py-4"><div className="flex items-center gap-2 font-black"><Ticket size={17} className="text-primary" /> Bet slip <span className="grid size-5 place-items-center rounded-full bg-primary text-[10px] text-primary-foreground">{selections.length}</span></div><button onClick={() => setSelections([])} className="text-xs text-muted-foreground hover:text-foreground">Futa yote</button></div>
            <div className="p-4">
              {selections.length === 0 ? <div className="py-8 text-center"><Ticket size={28} className="mx-auto text-muted-foreground/60" /><p className="mt-3 text-sm font-bold">Chagua odds kuanza</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Bonyeza odds yoyote kwenye mchezo kuiongeza hapa.</p></div> : <div className="space-y-3">{selections.map(({ fixture, pick }) => <div key={fixture.id} className="rounded-lg bg-background p-3"><div className="flex items-start justify-between gap-2"><p className="text-xs font-bold leading-5">{fixture.home} vs {fixture.away}</p><button aria-label={`Ondoa ${fixture.home} dhidi ya ${fixture.away}`} onClick={() => setSelections((items) => items.filter((item) => item.fixture.id !== fixture.id))} className="text-muted-foreground hover:text-destructive"><X size={15} /></button></div><p className="mt-1 text-[11px] text-muted-foreground">{pick === 0 ? '1' : pick === 1 ? 'Sare' : '2'} <span className="font-black text-primary">@ {fixture.odds[pick]}</span></p></div>)}</div>}
              <label htmlFor="stake" className="mt-4 block text-xs font-bold text-muted-foreground">Kiasi cha mfano (TZS)</label><div className="mt-2 flex items-center rounded-lg border border-border bg-background px-3"><span className="text-xs font-bold text-muted-foreground">TZS</span><input id="stake" inputMode="numeric" type="number" min="0" value={stake} onChange={(event) => setStake(event.target.value)} className="w-full bg-transparent px-2 py-3 text-sm font-bold outline-none" /></div>
              <div className="mt-3 flex justify-between text-xs"><span className="text-muted-foreground">Odds jumla</span><span className="font-bold">{selections.length ? oddsTotal.toFixed(2) : '—'}</span></div><div className="mt-2 flex justify-between text-xs"><span className="text-muted-foreground">Ushindi unaowezekana</span><span className="font-black text-primary">TZS {selections.length ? possibleWin.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—'}</span></div>
              <button disabled={!selections.length} onClick={() => showNotice('Hii ni demo tu — hakuna dau halisi linalowekwa')} className="mt-4 w-full rounded-lg bg-primary py-3 text-sm font-black text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40">Weka dau la demo</button>
              <p className="mt-3 text-center text-[10px] leading-4 text-muted-foreground">Demo ya burudani tu. Hakuna pesa au dau halisi.</p>
            </div>
          </aside>
        </div>
      </main>

      <footer className="border-t border-border bg-card/60"><div className="mx-auto flex max-w-[1320px] flex-col gap-3 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between md:px-8"><span className="flex items-center gap-2"><CircleHelp size={14} /> Cheza kwa uwajibikaji. Umri wa miaka 18 na zaidi.</span><span>Lagobet Demo • Odds na data ni za mfano.</span></div></footer>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-background/95 py-2 backdrop-blur lg:hidden" aria-label="Urambazaji wa chini">
        {[navItems[0], navItems[2], navItems[3], { label: 'Mimi', icon: UserRound }].map(({ label, icon: Icon }) => <button key={label} onClick={() => { setActiveNav(label); if (label === 'Live') setActiveTab('Live'); if (label === 'Nyumbani' || label === 'Michezo') setActiveTab('Yote'); if (label === 'Bet slip') showNotice(`${selections.length} chaguo kwenye bet slip`) }} className={`flex flex-col items-center gap-1 py-1 text-[10px] font-bold ${activeNav === label ? 'text-primary' : 'text-muted-foreground'}`}><Icon size={19} /><span>{label}</span></button>)}
      </nav>

      {notice && <div role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-semibold shadow-xl lg:bottom-6">{notice}</div>}
    </div>
  )
}
