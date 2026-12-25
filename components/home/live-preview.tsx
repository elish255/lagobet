'use client'

import { ChevronRight, Lock } from 'lucide-react'
import { OddsValue, type OddsMovement } from '@/components/home/market-odds'

export type LivePreviewOutcome = {
  key: string
  label: string
  odds: number
  movement?: OddsMovement
  selected: boolean
  locked: boolean
  onToggle: () => void
}

export type LivePreviewMatch = {
  id: string
  minuteLabel: string
  period: string
  competition: string
  home: string
  away: string
  homeScore: number | null
  awayScore: number | null
  marketCount: number
  outcomes: (LivePreviewOutcome | null)[]
  onOpen: () => void
}

type Props = {
  matches: LivePreviewMatch[]
  total: number
  onAll: () => void
}

export default function LivePreview({ matches, total, onAll }: Props) {
  if (matches.length === 0) return null

  return (
    <section aria-labelledby="live-preview-heading" className="mt-2 bg-ticket-summary text-on-media">
      <div className="flex items-center gap-3 border-b border-on-media/10 px-3 py-2.5">
        <h2 id="live-preview-heading" className="text-lg font-black tracking-tight">Live</h2>
        <span className="border-l border-on-media/20 pl-3 text-sm font-bold text-up">Soka</span>
        <button type="button" onClick={onAll} className="ml-auto flex items-center gap-0.5 text-sm font-bold text-on-media/80 transition hover:text-on-media">
          {total}
          <ChevronRight size={16} aria-hidden="true" />
          <span className="sr-only">Mechi zote za live</span>
        </button>
      </div>

      <div className="flex items-center px-3 py-1 text-[11px] font-bold text-on-media/60" aria-hidden="true">
        <span className="flex-1" />
        <span className="flex w-[54%] gap-1 text-center">
          <span className="flex-1">1</span>
          <span className="flex-1">X</span>
          <span className="flex-1">2</span>
        </span>
      </div>

      <ul>
        {matches.map((match) => {
          const hasScore = match.homeScore != null && match.awayScore != null
          return (
            <li key={match.id} className="border-b border-on-media/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-mono font-bold tabular-nums text-up">{match.minuteLabel}</span>
                {match.period && <span className="font-bold text-up">{match.period}</span>}
                <span className="min-w-0 truncate text-on-media/60">{match.competition}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <button type="button" onClick={match.onOpen} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{match.home}</span>
                    {hasScore && <span className="font-mono text-sm font-bold tabular-nums">{match.homeScore}</span>}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{match.away}</span>
                    {hasScore && <span className="font-mono text-sm font-bold tabular-nums">{match.awayScore}</span>}
                  </span>
                  <span className="text-[11px] font-semibold text-on-media/60">{`+${match.marketCount}`}</span>
                  <span className="sr-only">{`Fungua masoko yote ya ${match.home} dhidi ya ${match.away}`}</span>
                </button>
                <div className="flex w-[54%] shrink-0 gap-1">
                  {match.outcomes.map((outcome, index) => {
                    if (!outcome) return <span key={`empty-${index}`} className="grid h-12 flex-1 place-items-center rounded bg-on-media/5 text-sm text-on-media/40"><span aria-hidden="true">–</span><span className="sr-only">Haipatikani</span></span>
                    return (
                      <button
                        key={outcome.key}
                        type="button"
                        disabled={outcome.locked}
                        aria-pressed={outcome.selected}
                        aria-label={`${outcome.label}, ${match.home} dhidi ya ${match.away}, odds ${outcome.odds.toFixed(2)}`}
                        onClick={outcome.onToggle}
                        className={`flex h-12 min-w-0 flex-1 items-center justify-center rounded font-mono text-[15px] font-bold tabular-nums transition disabled:cursor-not-allowed disabled:opacity-60 ${outcome.selected ? 'bg-odds-selected text-on-media' : 'bg-on-media/10 text-on-media hover:bg-on-media/15'}`}
                      >
                        {outcome.locked ? <Lock size={13} aria-hidden="true" /> : <OddsValue odds={outcome.odds} movement={outcome.movement} selected={outcome.selected} />}
                      </button>
                    )
                  })}
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      <button type="button" onClick={onAll} className="flex w-full items-center justify-center gap-1 py-3 text-sm font-bold text-up transition hover:brightness-110">
        Mechi zote za live
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </section>
  )
}
