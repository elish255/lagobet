'use client'

import Image from 'next/image'
import Link from 'next/link'
import useSWR from 'swr'
import { fetchJackpotFeed, type JackpotFeed } from '@/lib/jackpot'

const money = (amount: number) => `TZS ${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
const closingTime = (value: string) => new Date(value).toLocaleString('sw-TZ', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' })

const cardClass = 'relative isolate flex min-h-[4.75rem] min-w-0 flex-col justify-center overflow-hidden rounded-xl bg-scrim px-3 py-2.5 text-on-media transition hover:brightness-110'
const tagClass = 'text-[10px] font-extrabold uppercase tracking-[0.14em]'
const amountClass = 'mt-1 truncate font-mono text-lg font-bold leading-none text-brand-gold'
const noteClass = 'mt-1 truncate text-[11px] text-on-media/70'

export default function JackpotCards() {
  const { data, isLoading } = useSWR<JackpotFeed>('/api/jackpots', fetchJackpotFeed, { refreshInterval: 60_000 })
  const jackpot = data?.jackpot ?? null

  return (
    <section aria-label="Jackpot na kasino" className="grid grid-cols-2 gap-2 px-2 pt-2.5">
      <Link href="/jackpot" className={cardClass}>
        <Image src="/images/football-supporters.webp" alt="" fill sizes="(max-width: 1280px) 50vw, 380px" className="-z-20 object-cover" />
        <span className="absolute inset-0 -z-10 bg-gradient-to-r from-brand-deep/95 to-brand-deep/55" aria-hidden="true" />
        <span className={`${tagClass} text-primary`}>Sports Jackpot</span>
        <span className={amountClass}>{jackpot ? money(jackpot.prize_tzs) : isLoading ? 'Inapakia…' : 'Raundi mpya inakuja'}</span>
        <span className={noteClass}>{jackpot ? `${jackpot.matches.length} mechi · inafungwa ${closingTime(jackpot.closes_at)}` : 'Rudi baadaye kucheza'}</span>
      </Link>
      <Link href="/casino" className={cardClass}>
        <Image src="/images/plinko-card.webp" alt="" fill sizes="(max-width: 1280px) 50vw, 380px" className="-z-20 object-cover" />
        <span className="absolute inset-0 -z-10 bg-gradient-to-r from-scrim/95 to-scrim/55" aria-hidden="true" />
        <span className={`${tagClass} text-brand-gold`}>Kasino</span>
        <span className={amountClass}>Michezo ya papo hapo</span>
        <span className={noteClass}>Aviator · Mines · Plinko · Dice</span>
      </Link>
    </section>
  )
}
