'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Gamepad2, LayoutGrid, Plane, Radio, ScanLine, Trophy } from 'lucide-react'

const tiles = [
  { href: '/aviator', label: 'Aviator', image: '/images/aviator-banner.webp' },
  { href: '/jackpot', label: 'Jackpot', image: '/images/football-night.webp' },
  { href: '/mines', label: 'Mines', image: '/images/mines-card.webp' },
  { href: '/plinko', label: 'Plinko', image: '/images/plinko-card.webp' },
  { href: '/dice', label: 'Dice', image: '/images/dice-card.webp' },
  { href: '/slots', label: 'Slots', image: '/images/casino/slots.webp' },
  { href: '/wheel', label: 'Wheel', image: '/images/wheel-card.webp' },
]

export type QuickLink = { key: string; label: string; onSelect: () => void }

type Props = {
  liveCount: number
  quickLinks: QuickLink[]
  onAllSports: () => void
  onLive: () => void
  onLoadCode: () => void
}

const shortcutClass = 'flex min-w-0 flex-1 flex-col items-center gap-1.5 py-2 text-foreground transition hover:text-brand-text'
const shortcutLabel = 'text-[11px] font-semibold leading-none'

export default function HomeTop({ liveCount, quickLinks, onAllSports, onLive, onLoadCode }: Props) {
  return (
    <div className="flex flex-col gap-1 bg-card pb-2">
      <nav aria-label="Michezo maarufu" className="no-scrollbar flex gap-2 overflow-x-auto px-2 pt-2">
        {tiles.map((tile) => (
          <Link key={tile.href} href={tile.href} className="relative h-17 w-[4.5rem] shrink-0 overflow-hidden rounded-lg bg-brand-deep">
            <Image src={tile.image} alt="" fill sizes="72px" className="object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-scrim/85 to-transparent px-1.5 pb-1 pt-4 text-[11px] font-bold leading-tight text-on-media">{tile.label}</span>
          </Link>
        ))}
      </nav>

      <nav aria-label="Njia za mkato" className="flex px-1">
        <button type="button" onClick={onAllSports} className={shortcutClass}>
          <LayoutGrid size={22} aria-hidden="true" />
          <span className={shortcutLabel}>Michezo yote</span>
        </button>
        <button type="button" onClick={onLive} className={`${shortcutClass} relative`}>
          <Radio size={22} aria-hidden="true" />
          <span className={shortcutLabel}>Live</span>
          {liveCount > 0 && <span className="absolute right-[18%] top-1 rounded-full bg-crash px-1 text-[9px] font-black leading-[14px] text-on-media">{liveCount}</span>}
        </button>
        <button type="button" onClick={onLoadCode} className={shortcutClass}>
          <ScanLine size={22} aria-hidden="true" />
          <span className={shortcutLabel}>Load Code</span>
        </button>
        <Link href="/aviator" className={shortcutClass}>
          <Plane size={22} aria-hidden="true" className="text-crash" />
          <span className={shortcutLabel}>Aviator</span>
        </Link>
        <Link href="/jackpot" className={shortcutClass}>
          <Trophy size={22} aria-hidden="true" />
          <span className={shortcutLabel}>Jackpot</span>
        </Link>
        <Link href="/casino" className={shortcutClass}>
          <Gamepad2 size={22} aria-hidden="true" />
          <span className={shortcutLabel}>Kasino</span>
        </Link>
      </nav>

      {quickLinks.length > 0 && (
        <nav aria-label="Viungo vya haraka" className="no-scrollbar flex gap-2 overflow-x-auto px-2">
          {quickLinks.map((link) => (
            <button key={link.key} type="button" onClick={link.onSelect} className="flex h-14 w-32 shrink-0 items-center border-t-[3px] border-primary bg-surface px-2.5 text-left text-xs font-extrabold uppercase leading-tight text-foreground shadow-sm transition hover:bg-odd">
              <span className="line-clamp-2 text-pretty">{link.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
