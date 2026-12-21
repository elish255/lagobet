'use client'

import Link from 'next/link'
import { Bomb, Cherry, ChevronRight, CircleDot, Coins, Disc3, Goal, Grid3x3, Rocket, Scissors, Ticket, Dices, FerrisWheel, Gamepad2, Gift, Plane, Play, Trophy, UserRound, Volleyball, X, type LucideIcon } from 'lucide-react'
import { AppInstallButton } from '@/components/app-install'
import BrandMark from '@/components/home/brand-mark'
import { LanguageToggle } from '@/components/home/site-header'

export type MenuSport = { key: string; label: string; count: number }
export type MenuLeague = { name: string; count: number }

type Props = {
  signedIn: boolean
  liveCount: number
  sports: MenuSport[]
  leagues: MenuLeague[]
  activeSport: string
  onLive: () => void
  onSports: () => void
  onSport: (key: string) => void
  onLeague: (name: string) => void
  onClose?: () => void
}

type Tone = 'live' | 'brand' | 'sky'
const toneClass: Record<Tone, string> = {
  live: 'bg-crash/15 text-crash',
  brand: 'bg-primary/20 text-brand-text',
  sky: 'bg-secondary/15 text-secondary',
}

const tileClass = 'relative flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-1.5 py-3 text-center transition hover:border-primary/60'
const sectionTitleClass = 'px-3.5 pb-1.5 pt-5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground'
const rowClass = 'flex min-h-10 w-full items-center gap-3 border-b border-border px-1 text-left text-sm font-semibold transition last:border-b-0 hover:text-brand-text'

const casinoLinks: { href: string; label: string; icon: LucideIcon; hot?: boolean }[] = [
  { href: '/aviator', label: 'Aviator', icon: Plane, hot: true },
  { href: '/mines', label: 'Mines', icon: Bomb },
  { href: '/dice', label: 'Dice', icon: Dices },
  { href: '/plinko', label: 'Plinko', icon: CircleDot },
  { href: '/wheel', label: 'Lucky Wheel', icon: FerrisWheel },
  { href: '/coinflip', label: 'Coin Flip', icon: Coins },
  { href: '/slots', label: 'Lucky 777', icon: Cherry },
  { href: '/penalty', label: 'Penalty Kick', icon: Goal },
  { href: '/limbo', label: 'Rocket Limbo', icon: Rocket },
  { href: '/roulette', label: 'Roulette', icon: Disc3 },
  { href: '/keno', label: 'Keno', icon: Grid3x3 },
  { href: '/scratch', label: 'Scratch & Win', icon: Ticket },
  { href: '/rps', label: 'Rock Paper Scissors', icon: Scissors },
]

function TileContent({ icon: Icon, tone, label, badge }: { icon: LucideIcon; tone: Tone; label: string; badge?: { text: string; tone: 'new' | 'hot' } }) {
  return (
    <>
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${toneClass[tone]}`}><Icon size={17} aria-hidden="true" /></span>
      <span className="max-w-full truncate text-[11px] font-extrabold uppercase leading-none tracking-wide">{label}</span>
      {badge && <span className={`absolute right-1.5 top-1.5 rounded px-1 py-px text-[9px] font-black uppercase leading-tight ${badge.tone === 'new' ? 'bg-primary text-primary-foreground' : 'bg-crash text-on-media'}`}>{badge.text}</span>}
    </>
  )
}

export default function SideMenu({ signedIn, liveCount, sports, leagues, activeSport, onLive, onSports, onSport, onLeague, onClose }: Props) {
  const run = (action: () => void) => () => {
    action()
    onClose?.()
  }

  return (
    <div className="flex flex-col pb-6">
      {onClose && (
        <div className="flex h-13 items-center justify-between border-b border-border px-3.5">
          <BrandMark />
          <button type="button" onClick={onClose} aria-label="Funga menyu" className="grid size-8 place-items-center rounded-lg bg-surface text-muted-foreground transition hover:text-foreground">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 px-3.5 pt-3.5">
        <button type="button" onClick={run(onLive)} className={tileClass} aria-label={`Live, mechi ${liveCount}`}>
          <TileContent icon={Play} tone="live" label="Live" />
        </button>
        <Link href="/jackpot" onClick={onClose} className={tileClass}>
          <TileContent icon={Trophy} tone="brand" label="Jackpot" badge={{ text: 'New', tone: 'new' }} />
        </Link>
        <Link href="/casino" onClick={onClose} className={tileClass}>
          <TileContent icon={Gamepad2} tone="sky" label="Casino" />
        </Link>
        <Link href="/aviator" onClick={onClose} className={tileClass}>
          <TileContent icon={Plane} tone="live" label="Aviator" badge={{ text: 'Hot', tone: 'hot' }} />
        </Link>
        <button type="button" onClick={run(onSports)} className={tileClass}>
          <TileContent icon={Volleyball} tone="brand" label="Michezo" />
        </button>
        <Link href={signedIn ? '/account' : '/auth?mode=login'} onClick={onClose} className={tileClass}>
          <TileContent icon={UserRound} tone="sky" label="Akaunti" />
        </Link>
      </div>

      <h2 className={sectionTitleClass}>Casino Games</h2>
      <nav className="flex flex-col px-3.5" aria-label="Michezo ya kasino">
        {casinoLinks.map(({ href, label, icon: Icon, hot }) => (
          <Link key={href} href={href} onClick={onClose} className={`${rowClass} text-foreground`}>
            <Icon size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {hot && <span className="rounded-full bg-fab-from px-2 py-0.5 text-[10px] font-black uppercase text-on-media">Hot</span>}
            <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </Link>
        ))}
      </nav>

      <h2 className={sectionTitleClass}>Michezo</h2>
      <nav className="flex flex-col px-3.5" aria-label="Michezo yote">
        {sports.map((sport) => (
          <button key={sport.key} type="button" onClick={run(() => onSport(sport.key))} aria-pressed={activeSport === sport.key} className={`${rowClass} ${activeSport === sport.key ? 'text-brand-text' : sport.count === 0 ? 'text-muted-foreground' : 'text-foreground'}`}>
            <span className="min-w-0 flex-1 truncate pl-7">{sport.label}</span>
            <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">{sport.count}</span>
            <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </button>
        ))}
      </nav>

      {leagues.length > 0 && (
        <>
          <h2 className={sectionTitleClass}>Ligi</h2>
          <nav className="flex flex-col px-3.5" aria-label="Ligi">
            {leagues.map((league) => (
              <button key={league.name} type="button" onClick={run(() => onLeague(league.name))} className={`${rowClass} text-foreground`}>
                <span className="min-w-0 flex-1 truncate pl-7">{league.name}</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">{league.count}</span>
                <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              </button>
            ))}
          </nav>
        </>
      )}

      <h2 className={sectionTitleClass}>Zaidi</h2>
      <div className="flex flex-col gap-3 px-3.5">
        <Link href="/promosheni" onClick={onClose} className={`${rowClass} text-foreground`}>
          <Gift size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">Promosheni</span>
          <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <LanguageToggle className="inline-flex" />
          <AppInstallButton />
        </div>
      </div>
    </div>
  )
}
