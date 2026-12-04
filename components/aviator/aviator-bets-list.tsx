'use client'

import Image from 'next/image'
import { memo, useState, type CSSProperties } from 'react'
import { formatTzs, type AviatorHistoryBet, type AviatorPublicBet } from '@/lib/aviator'

type Props = {
  bets: AviatorPublicBet[]
  betsCount: number
  myHistory: AviatorHistoryBet[]
  signedIn: boolean
}

type Tab = 'all' | 'previous' | 'top'

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All Bets' },
  { value: 'previous', label: 'Previous' },
  { value: 'top', label: 'Top' },
]
const AVATARS = [2, 11, 9, 21, 3, 10, 19, 22, 13, 17, 5, 8, 15, 23, 7, 4, 20]

export function multiplierStyle(value: number): CSSProperties {
  if (value >= 10) return { color: '#ff3fa4', backgroundColor: 'rgb(255 63 164 / 15%)' }
  if (value >= 2) return { color: '#b77aff', backgroundColor: 'rgb(163 92 255 / 18%)' }
  return { color: '#55baff', backgroundColor: 'rgb(62 166 255 / 18%)' }
}

function avatarIndex(label: string, index: number) {
  let hash = index + 17
  for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) >>> 0
  return AVATARS[hash % AVATARS.length]
}

export const AviatorBetsList = memo(function AviatorBetsList({ bets, betsCount, myHistory, signedIn }: Props) {
  const [tab, setTab] = useState<Tab>('all')
  const totalWin = bets.reduce((sum, bet) => sum + (bet.payout ?? 0), 0)
  const winningBets = bets.filter((bet) => Number(bet.payout) > 0).length
  const settledWithoutWin = Math.max(0, betsCount - winningBets)
  const progressPercent = betsCount > 0 ? Math.min(100, (winningBets / betsCount) * 100) : 0
  const topWins = bets.filter((bet) => Number(bet.payout) > 0).sort((a, b) => (b.payout ?? 0) - (a.payout ?? 0)).slice(0, 20)

  return (
    <section aria-label="Bets" className="flex flex-col gap-2 rounded-2xl bg-[#1b1c1d] p-2.5 text-white sm:p-3">
      <div className="grid grid-cols-3 rounded-full bg-black/40 p-1" role="tablist" aria-label="Bet lists">
        {TABS.map(({ value, label }) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
            className={`rounded-full py-1.5 text-sm font-semibold transition-colors ${tab === value ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'all' ? (
        <>
          <div className="flex items-end justify-between gap-3 rounded-xl bg-black/20 px-2 py-2">
            <div className="min-w-0">
              <div className="flex h-8 -space-x-2" aria-hidden="true">
                {bets.slice(0, 3).map((bet, index) => (
                  <Avatar key={`${bet.player}-${index}`} player={bet.player} index={index} className="ring-[#1b1c1d]" />
                ))}
              </div>
              <p className="mt-1 text-sm tabular-nums text-white/90">
                <span className="font-semibold">{settledWithoutWin}</span>/{betsCount} <span className="text-white/60">Bets</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xl font-extrabold tabular-nums sm:text-2xl">{formatTzs(totalWin)}.00</p>
              <p className="text-xs text-white/60">Total win TZS</p>
            </div>
          </div>
          <div role="progressbar" aria-label="Winning bets" aria-valuemin={0} aria-valuemax={betsCount} aria-valuenow={winningBets}
            className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#28a909] transition-[width] duration-300" style={{ width: `${progressPercent}%` }} />
          </div>
          <BetsTable rows={bets.map((bet, index) => ({
            key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout, avatar: avatarIndex(bet.player, index),
          }))} empty="No bets in this round yet." labelHeader="Player" />
        </>
      ) : null}

      {tab === 'previous' ? (
        signedIn ? (
          <BetsTable rows={myHistory.map((bet, index) => ({
            key: bet.id, label: new Date(bet.created_at).toLocaleTimeString('sw-TZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' }),
            stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout, avatar: avatarIndex('history', index),
          }))} empty="You have not played Aviator yet." labelHeader="Time" />
        ) : <p className="py-6 text-center text-sm text-white/50">Login to see your previous bets.</p>
      ) : null}

      {tab === 'top' ? (
        <BetsTable rows={topWins.map((bet, index) => ({
          key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout, avatar: avatarIndex(bet.player, index),
        }))} empty="No wins in this round yet." labelHeader="Player" />
      ) : null}
    </section>
  )
})

function Avatar({ player, index, className = '' }: { player: string; index: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  const file = AVATARS[avatarIndex(player, index) % AVATARS.length]
  return (
    <span className={`grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#1b1c1d] bg-[#344454] text-xs font-bold text-white ${className}`}>
      {!failed ? <Image src={`/img/avatars/${file}.webp`} alt="" width={32} height={32} unoptimized onError={() => setFailed(true)} className="size-full object-cover" /> : player.slice(0, 1).toUpperCase()}
    </span>
  )
}

type Row = { key: string; label: string; stake: number; multiplier: number | null; payout: number | null; avatar: number }

function BetsTable({ rows, empty, labelHeader }: { rows: Row[]; empty: string; labelHeader: string }) {
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-white/50">{empty}</p>
  return (
    <div className="max-h-[34rem] overflow-y-auto">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(4.7rem,6.2rem)_2.5rem_minmax(4.8rem,6.2rem)] items-center gap-1.5 px-2 pb-1 text-[11px] text-white/50 sm:gap-2 sm:px-3 sm:text-xs">
        <span>{labelHeader}</span><span className="text-right">Bet TZS</span><span className="text-center">X</span><span className="text-right">Win TZS</span>
      </div>
      <ul className="grid gap-1.5">
        {rows.map((row) => {
          const won = Number(row.payout) > 0
          return (
            <li key={row.key} className={`grid grid-cols-[minmax(0,1fr)_minmax(4.7rem,6.2rem)_2.5rem_minmax(4.8rem,6.2rem)] items-center gap-1.5 rounded-full border py-1 pr-2 pl-1 text-xs tabular-nums sm:gap-2 sm:pr-3 sm:text-sm ${won ? 'border-[#2d7025] bg-[#1c321b]' : 'border-transparent bg-black/35'}`}>
              <span className="flex min-w-0 items-center gap-2">
                <Avatar player={row.label} index={row.avatar} className={won ? '!border-[#1c321b]' : '!border-[#101112]'} />
                <span className="truncate font-semibold text-white/90">{row.label}</span>
              </span>
              <span className="truncate text-right text-white/85">{formatTzs(row.stake)}.00</span>
              <span className="text-center">
                {row.multiplier ? <span className="rounded-full px-1 py-0.5 text-[10px] font-bold sm:px-1.5 sm:text-xs" style={multiplierStyle(row.multiplier)}>{row.multiplier.toFixed(2)}x</span> : null}
              </span>
              <span className="truncate text-right font-semibold text-white">{won ? `${formatTzs(row.payout!)}.00` : ''}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
