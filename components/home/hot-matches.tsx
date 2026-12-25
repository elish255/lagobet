'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Lock, ScanLine, Search } from 'lucide-react'
import TeamCrest from '@/components/home/team-crest'
import MatchTags from '@/components/home/match-tags'

export type HotOutcome = { key: string; label: string; odds: number; selected: boolean; locked: boolean; onToggle: () => void }
export type HotMatch = {
  id: string
  shortId: string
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

type HotTab = 'matches' | 'games' | 'codes'

const games = [
  { href: '/aviator', label: 'Aviator', image: '/images/aviator-banner.webp' },
  { href: '/mines', label: 'Mines', image: '/images/mines-card.webp' },
  { href: '/plinko', label: 'Plinko', image: '/images/plinko-card.webp' },
  { href: '/dice', label: 'Dice', image: '/images/dice-card.webp' },
  { href: '/slots', label: 'Slots', image: '/images/casino/slots.webp' },
  { href: '/wheel', label: 'Wheel', image: '/images/wheel-card.webp' },
]

type Props = {
  matches: HotMatch[]
  publishedCode: string | null
  onLoadCode: () => void
  onSearch: () => void
}

export default function HotMatches({ matches, publishedCode, onLoadCode, onSearch }: Props) {
  const [tab, setTab] = useState<HotTab>('matches')
  const leagues = [...new Set(matches.map((match) => match.competition))].slice(0, 8)
  const [league, setLeague] = useState<string | null>(null)
  const shown = league ? matches.filter((match) => match.competition === league) : matches

  return (
    <section aria-labelledby="hot-heading" className="mt-2 flex flex-col gap-2.5 bg-card py-3">
      <div className="flex items-center gap-4 px-3">
        <h2 id="hot-heading" className="text-xl font-black tracking-tight">Hot</h2>
        <nav aria-label="Sehemu za Hot" className="no-scrollbar flex min-w-0 flex-1 gap-4 overflow-x-auto">
          <button type="button" aria-pressed={tab === 'matches'} onClick={() => setTab('matches')} className={tabClass(tab === 'matches')}>Mechi</button>
          <button type="button" aria-pressed={tab === 'games'} onClick={() => setTab('games')} className={tabClass(tab === 'games')}>Games</button>
          <button type="button" aria-pressed={tab === 'codes'} onClick={() => setTab('codes')} className={tabClass(tab === 'codes')}>Codes</button>
          <Link href="/aviator" className={tabClass(false)}>Aviator</Link>
          <Link href="/casino" className={tabClass(false)}>Kasino</Link>
        </nav>
        <button type="button" onClick={onSearch} aria-label="Tafuta mechi" className="grid size-9 shrink-0 place-items-center rounded-md border-2 border-up text-up transition hover:bg-up/10">
          <Search size={17} aria-hidden="true" />
        </button>
      </div>

      {tab === 'matches' && (
        matches.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">Hakuna mechi moto kwa sasa.</p>
        ) : (
          <>
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-3" role="group" aria-label="Chagua ligi">
              <button type="button" aria-pressed={league === null} onClick={() => setLeague(null)} className={chipClass(league === null)}>Top</button>
              {leagues.map((name) => (
                <button key={name} type="button" aria-pressed={league === name} onClick={() => setLeague(name)} className={chipClass(league === name)}>{name}</button>
              ))}
            </div>
            <ul className="no-scrollbar relative flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-1">
              {shown.map((match) => (
                <li key={match.id} className="flex w-[85%] max-w-80 shrink-0 snap-start flex-col gap-2 rounded-lg border border-border bg-surface p-2.5">
                  <button type="button" onClick={match.onOpen} className="flex flex-col gap-2 text-left">
                    <span className="flex items-center justify-between gap-2">
                      <MatchTags isHot={match.isHot} isBoosted={match.isBoosted} />
                      <span className="min-w-0 truncate text-[11px] font-semibold text-brand-text">{match.competition}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                        <TeamCrest name={match.home} />
                        <span className="w-full truncate text-xs font-semibold text-muted-foreground">{match.home}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-center">
                        <span className="font-mono text-base font-bold tabular-nums">{match.timeLabel}</span>
                        <span className="text-[11px] font-medium text-muted-foreground">{match.dayLabel}</span>
                        <span className="text-[10px] font-medium text-muted-foreground">{`ID ${match.shortId}`}</span>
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
          </>
        )
      )}

      {tab === 'games' && (
        <ul className="grid grid-cols-3 gap-2 px-3 min-[480px]:grid-cols-6">
          {games.map((game) => (
            <li key={game.href}>
              <Link href={game.href} className="relative block aspect-square overflow-hidden rounded-lg bg-brand-deep">
                <Image src={game.image} alt="" fill sizes="(min-width: 640px) 120px, 33vw" className="object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-scrim/85 to-transparent px-2 pb-1.5 pt-6 text-xs font-bold text-on-media">{game.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {tab === 'codes' && (
        <div className="mx-3 flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
          <ScanLine size={22} aria-hidden="true" className="shrink-0 text-brand-text" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-muted-foreground">{publishedCode ? 'Code ya leo' : 'Load booking code'}</p>
            <p className="truncate font-mono text-base font-black tracking-widest">{publishedCode ?? 'Weka code ya mkeka'}</p>
          </div>
          <button type="button" onClick={onLoadCode} className="h-9 shrink-0 rounded-md bg-up px-3 text-xs font-bold text-on-media transition hover:brightness-110">Load</button>
        </div>
      )}
    </section>
  )
}

function tabClass(active: boolean) {
  return `shrink-0 border-b-2 py-1 text-sm font-bold transition ${active ? 'border-up text-up' : 'border-transparent text-muted-foreground hover:text-foreground'}`
}

function chipClass(active: boolean) {
  return `h-8 max-w-44 shrink-0 truncate rounded-full border px-3 text-xs font-bold transition ${active ? 'border-foreground bg-surface text-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground'}`
}
