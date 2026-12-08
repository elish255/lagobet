'use client'

import { ArrowDown, ArrowUp, ChevronRight, Lock } from 'lucide-react'

export type LiveUpdateOutcome = {
  key: string
  label: string
  odds: number
  locked: boolean
  selected: boolean
  movement?: 'up' | 'down'
  onSelect: () => void
}

export type LiveUpdateItem = {
  id: string
  competition: string
  sportLabel: string
  homeTeam: string
  awayTeam: string
  homeScore: number | null
  awayScore: number | null
  minuteLabel: string
  outcomes: LiveUpdateOutcome[]
}

const placeholderLabels = ['1', 'X', '2']

function TeamLine({ name, score }: { name: string; score: number | null }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="truncate text-base font-semibold">{name}</span>
      <span className={`text-lg font-black tabular-nums ${score == null ? 'text-muted-foreground' : 'text-brand-text'}`}>{score ?? '–'}</span>
    </div>
  )
}

function OutcomeButton({ outcome, match }: { outcome: LiveUpdateOutcome; match: string }) {
  const MovementIcon = outcome.movement === 'up' ? ArrowUp : ArrowDown
  if (outcome.locked) {
    return (
      <button type="button" disabled aria-label={`${outcome.label}, ${match}, imefungwa`} className="flex min-h-11 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
        <Lock size={14} aria-hidden="true" />
      </button>
    )
  }
  return (
    <button
      type="button"
      aria-pressed={outcome.selected}
      aria-label={`${outcome.label}, ${match}, odds ${outcome.odds.toFixed(2)}`}
      onClick={outcome.onSelect}
      className={`flex min-h-11 items-center justify-between gap-1 rounded-lg border px-2.5 text-xs transition ${outcome.selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary/60'}`}
    >
      <span>{outcome.label}</span>
      <span className={`inline-flex items-center gap-1 text-sm font-black tabular-nums ${outcome.selected ? 'text-primary-foreground' : 'text-foreground'}`}>
        {outcome.movement && <MovementIcon size={12} aria-hidden="true" className={outcome.selected ? '' : outcome.movement === 'up' ? 'text-primary' : 'text-crash'} />}
        {outcome.odds.toFixed(2)}
      </span>
    </button>
  )
}

export default function LiveUpdates({ items, total, onShowAll }: { items: LiveUpdateItem[]; total: number; onShowAll: () => void }) {
  if (items.length === 0) return null

  return (
    <section aria-labelledby="live-updates-heading" className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="live-updates-heading" className="flex items-center gap-2 text-xl font-black uppercase tracking-wide">
          Live updates
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-crash px-1.5 text-xs font-black text-foreground">{total}</span>
        </h2>
        <button type="button" onClick={onShowAll} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-bold text-brand-text hover:bg-card">
          Zote <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {items.map((item) => {
          const match = `${item.homeTeam} dhidi ya ${item.awayTeam}`
          const allLocked = item.outcomes.length === 0 || item.outcomes.every((outcome) => outcome.locked)
          return (
            <li key={item.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate text-xs text-muted-foreground">{item.sportLabel} · {item.competition}</span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-crash/15 px-2 py-0.5 text-xs font-black tabular-nums text-crash">
                  <span className="size-1.5 rounded-full bg-crash motion-safe:animate-pulse" aria-hidden="true" />
                  {item.minuteLabel}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <TeamLine name={item.homeTeam} score={item.homeScore} />
                <TeamLine name={item.awayTeam} score={item.awayScore} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {item.outcomes.length > 0
                  ? item.outcomes.map((outcome) => <OutcomeButton key={outcome.key} outcome={outcome} match={match} />)
                  : placeholderLabels.map((label) => (
                      <span key={label} className="flex min-h-11 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
                        <Lock size={14} aria-hidden="true" />
                        <span className="sr-only">{label} imefungwa</span>
                      </span>
                    ))}
              </div>
              <p className="text-xs text-muted-foreground">{allLocked ? 'Kubeti kumesimamishwa · odds zinasasishwa' : 'Gusa odds kuongeza kwenye bet slip'}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
