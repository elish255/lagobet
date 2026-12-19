'use client'

import { useState } from 'react'
import { Flame, Lock } from 'lucide-react'
import TeamCrest from '@/components/home/team-crest'

export type HotOutcome = { key: string; label: string; odds: number; selected: boolean; locked: boolean; onToggle: () => void }
export type HotMatch = {
  id: string
  competition: string
  home: string
  away: string
  timeLabel: string
  dayLabel: string
  isHot: boolean
  isBoosted: boolean
  outcomes: HotOutcome[]
  onOpen: () => void
}

export default function HotMatches({ matches }: { matches: HotMatch[] }) {
  const leagues = [...new Set(matches.map((match) => match.competition))].slice(0, 6)
  const [league, setLeague] = useState<string | null>(null)
  const shown = league ? matches.filter((match) => match.competition === league) : matches
  if (matches.length === 0) return null

  return (
    <section aria-labelledby="hot-heading" className="mt-2 flex flex-col gap-2 bg-card py-3">
      <div className="flex items-center gap-2 px-3">
        <Flame size={18} aria-hidden="true" className="text-crash" />
        <h2 id="hot-heading" className="text-lg font-black tracking-tight">Mechi Moto</h2>
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-3" role="group" aria-label="Chagua ligi">
        <button type="button" aria-pressed={league === null} onClick={() => setLeague(null)} className={chipClass(league === null)}>Zote</button>
        {leagues.map((name) => (
          <button key={name} type="button" aria-pressed={league === name} onClick={() => setLeague(name)} className={chipClass(league === name)}>{name}</button>
        ))}
      </div>
      <ul className="no-scrollbar relative flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-1">
        {shown.map((match) => (
          <li key={match.id} className="flex w-[85%] max-w-80 shrink-0 snap-start flex-col gap-2 rounded-lg border border-border bg-surface p-2.5">
            <button type="button" onClick={match.onOpen} className="flex flex-col gap-2 text-left">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-semibold text-brand-text underline-offset-2 hover:underline">{match.competition}</span>
                <span className="flex shrink-0 items-center gap-1">
                  {match.isHot && <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-black uppercase text-primary-foreground">HIT</span>}
                  {match.isBoosted && <span className="rounded-sm bg-accent px-1.5 py-0.5 text-[10px] font-black uppercase text-accent-foreground">BOOSTED</span>}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                  <TeamCrest name={match.home} />
                  <span className="w-full truncate text-xs font-semibold text-muted-foreground">{match.home}</span>
                </span>
                <span className="flex shrink-0 flex-col items-center">
                  <span className="font-mono text-base font-bold tabular-nums">{match.timeLabel}</span>
                  <span className="text-[11px] font-medium text-muted-foreground">{match.dayLabel}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                  <TeamCrest name={match.away} />
                  <span className="w-full truncate text-xs font-semibold text-muted-foreground">{match.away}</span>
                </span>
              </span>
              <span className="sr-only">Fungua masoko yote</span>
            </button>
            <div className="flex gap-1.5">
              {match.outcomes.map((outcome) => (
                <button key={outcome.key} type="button" disabled={outcome.locked} aria-pressed={outcome.selected} aria-label={`${outcome.label}, ${match.home} dhidi ya ${match.away}, odds ${outcome.odds.toFixed(2)}`} onClick={outcome.onToggle} className={`flex h-9 flex-1 items-center justify-between px-2.5 font-mono text-sm font-bold transition disabled:opacity-50 ${outcome.selected ? 'bg-odds-selected text-on-media' : 'bg-odds-cell text-odds-ink hover:brightness-95'}`}>
                  <span className="font-sans text-xs font-semibold">{outcome.label}</span>
                  {outcome.locked ? <Lock size={13} aria-hidden="true" /> : <span className="tabular-nums">{outcome.odds.toFixed(2)}</span>}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function chipClass(active: boolean) {
  return `h-8 max-w-44 shrink-0 truncate rounded-full border px-3 text-xs font-bold transition ${active ? 'border-primary bg-primary/15 text-brand-text' : 'border-border bg-card text-foreground hover:border-primary/60'}`
}
