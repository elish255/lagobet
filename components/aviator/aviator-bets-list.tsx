'use client'

import { memo, useState, type CSSProperties } from 'react'
import { formatTzs, type AviatorHistoryBet, type AviatorPublicBet, type AviatorPhase } from '@/lib/aviator'

type Props = {
  bets: AviatorPublicBet[]
  betsCount: number
  myHistory: AviatorHistoryBet[]
  signedIn: boolean
  roundId: number
  phase: AviatorPhase
  multiplier: number
  crashPoint: number | null
}

type Tab = 'all' | 'previous' | 'top'

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All Bets' },
  { value: 'previous', label: 'Previous' },
  { value: 'top', label: 'Top' },
]

const AVATAR_COUNT = 17

// Demo spectators are a clearly-labelled visual simulation. Their stakes and
// cashout targets are deterministic within a round, then change for the next
// round. They never enter the real bets API, wallet, or database.
const DEMO_PLAYERS = [
  'f***2','o***n','o***4','l***u','s***y','g***8','o***0','w***g','a***9','y***p',
  'm***c','i***f','k***0','i***5','a***h','r***9','p***8','k***z','d***s','c***o',
  'b***7','n***5','t***o','z***4','m***6','u***m','s***h','r***a','e***l','j***h',
  'h***e','p***6','b***e','s***w','g***e',
]
const DEMO_STAKES = [100000,100000,100000,50000,50000,30000,20000,19200,10000,10000,10000,6800,5000,5000,5000,5000,5000,5000,5000,5000,2500,2000,1500,1200,1000,1000,700,500,500,300,300,200,200,100,100]

function roundRandom(seed: number) {
  let value = (seed ^ 0x9e3779b9) >>> 0
  return () => {
    value = (value + 0x6D2B79F5) >>> 0
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeDemoBets(roundId: number, phase: AviatorPhase, multiplier: number, crashPoint: number | null): AviatorPublicBet[] {
  const random = roundRandom(roundId || 1)
  return DEMO_PLAYERS.map((player, index) => {
    // Stakes and cashout targets change between rounds, but remain stable
    // throughout the same round because the round ID seeds this generator.
    const stake = Math.max(100, Math.round((DEMO_STAKES[index] * (0.65 + random() * 0.8)) / 100) * 100)
    // Bias many demo players toward early cashouts, with a few later ones.
    const target = Math.round((1.08 + Math.pow(random(), 2.15) * 5.2) * 100) / 100
    const hasCashedOut = phase === 'flying' && multiplier >= target
    const won = hasCashedOut || (phase === 'crashed' && crashPoint !== null && target <= crashPoint)
    const lost = phase === 'crashed' && !won
    const cashout = won ? target : null
    return {
      player,
      stake,
      multiplier: cashout,
      payout: cashout ? Math.floor(stake * cashout) : null,
      status: won ? 'won' : lost ? 'lost' : 'active',
    }
  })
}

// Keep the same player avatar stable between refreshes without exposing user IDs.
function avatarForPlayer(player: string) {
  let hash = 0
  for (let index = 0; index < player.length; index += 1) {
    hash = (hash * 31 + player.charCodeAt(index)) | 0
  }
  return (Math.abs(hash) % AVATAR_COUNT) + 1
}

function PlayerAvatar({ player, size = 32 }: { player: string; size?: number }) {
  return (
    <img
      src={`/images/aviator-avatars/${avatarForPlayer(player)}.webp`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className="shrink-0 rounded-full border border-white/15 object-cover"
      style={{ width: size, height: size }}
    />
  )
}

export function multiplierStyle(value: number): CSSProperties {
  if (value >= 10) return { color: 'var(--aviator-high)' }
  if (value >= 2) return { color: 'var(--aviator-mid)' }
  return { color: 'var(--aviator-low)' }
}

export const AviatorBetsList = memo(function AviatorBetsList({ bets, betsCount, myHistory, signedIn, roundId, phase, multiplier, crashPoint }: Props) {
  const [tab, setTab] = useState<Tab>('all')
  // Keep simulated spectators in the same visible list as real bets on every round.
  // They are presentation-only and are explicitly marked so they cannot be mistaken
  // for funded player transactions.
  const demoBets = makeDemoBets(roundId, phase, multiplier, crashPoint)
  const visibleBets = [...bets, ...demoBets]
  const realBetsCount = Math.max(betsCount, bets.length)
  const visibleCount = realBetsCount + demoBets.length
  const totalWin = visibleBets.reduce((sum, bet) => sum + (bet.payout ?? 0), 0)
  const winningBets = visibleBets.filter((bet) => bet.status === 'won').length
  const progressPercent = visibleCount > 0 ? Math.min(100, (winningBets / visibleCount) * 100) : 0
  const topWins = visibleBets
    .filter((bet) => bet.payout)
    .sort((a, b) => (b.payout ?? 0) - (a.payout ?? 0))
    .slice(0, 20)

  return (
    <section aria-label="Bets" className="flex flex-col gap-4 rounded-2xl bg-card p-4">
      <div className="flex rounded-full bg-background p-1" role="tablist" aria-label="Bet lists">
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`flex-1 rounded-full py-1.5 text-sm font-semibold transition-colors ${tab === value ? 'bg-border text-foreground' : 'text-muted-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'all' ? (
        <>
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-2 flex -space-x-2" aria-label="Player avatars">
                {visibleBets.slice(0, 3).map((bet, index) => (
                  <PlayerAvatar key={`${bet.player}-${index}`} player={bet.player} size={30} />
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{winningBets}</span>/{visibleCount} Bets
                <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-400">WAMEJUMUISHWA WACHEZAJI WA MFANO</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold tabular-nums text-foreground">{formatTzs(totalWin)}</p>
              <p className="text-xs text-muted-foreground">Jumla ya ushindi unaoonekana (TZS)</p>
            </div>
          </div>
          <div
            role="progressbar"
            aria-label="Winning bets"
            aria-valuemin={0}
            aria-valuemax={visibleCount}
            aria-valuenow={winningBets}
            className="h-1.5 w-full overflow-hidden rounded-full bg-background"
          >
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progressPercent}%` }} />
          </div>
          <BetsTable
            rows={visibleBets.map((bet, index) => ({ key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout, avatar: avatarForPlayer(bet.player), status: bet.status, simulated: index >= bets.length }))}
            empty="No bets in this round yet."
            labelHeader="Player"
          />
        </>
      ) : null}

      {tab === 'previous' ? (
        signedIn ? (
          <BetsTable
            rows={myHistory.map((bet) => ({
              key: bet.id,
              label: new Date(bet.created_at).toLocaleTimeString('sw-TZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' }),
              stake: bet.stake,
              multiplier: bet.multiplier,
              payout: bet.payout,
            }))}
            empty="You have not played Aviator yet."
            labelHeader="Time"
          />
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">Login to see your previous bets.</p>
        )
      ) : null}

      {tab === 'top' ? (
        <BetsTable
          rows={topWins.map((bet, index) => ({ key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout, avatar: avatarForPlayer(bet.player), status: bet.status, simulated: demoBets.some((demo) => demo.player === bet.player) }))}
          empty="No wins in this round yet."
          labelHeader="Player"
        />
      ) : null}
    </section>
  )
})

type Row = { key: string; label: string; stake: number; multiplier: number | null; payout: number | null; avatar?: number; status?: 'active' | 'won' | 'lost'; simulated?: boolean }

function BetsTable({ rows, empty, labelHeader }: { rows: Row[]; empty: string; labelHeader: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="max-h-96 overflow-y-auto">
      <table className="w-full border-separate border-spacing-y-1.5 text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="px-3 pb-1 text-left font-medium">{labelHeader}</th>
            <th scope="col" className="px-3 pb-1 text-right font-medium">Bet TZS</th>
            <th scope="col" className="px-3 pb-1 text-right font-medium">X</th>
            <th scope="col" className="px-3 pb-1 text-right font-medium">Win TZS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className={`text-foreground ${row.payout ? 'bg-primary/15 ring-1 ring-primary/40' : 'bg-background/60'}`}
            >
              <td className="rounded-l-xl px-2 py-2 text-left font-medium">
                <span className="flex min-w-0 items-center gap-2">
                  {row.avatar ? <img src={`/images/aviator-avatars/${row.avatar}.webp`} alt="" width={30} height={30} loading="lazy" decoding="async" className="size-[30px] shrink-0 rounded-full border border-white/15 object-cover" /> : null}
                  <span className="flex min-w-0 flex-col"><span className="truncate">{row.label}</span>{row.simulated ? <span className="text-[9px] font-semibold uppercase tracking-wide text-amber-400">Mchezaji wa mfano</span> : null}</span>
                </span>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{formatTzs(row.stake)}</td>
              <td className="px-3 py-2.5 text-right">
                {row.multiplier ? (
                  <span
                    className="inline-block rounded-md bg-background px-1.5 py-0.5 font-semibold tabular-nums"
                    style={multiplierStyle(row.multiplier)}
                  >
                    {`${row.multiplier.toFixed(2)}x`}
                  </span>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </td>
              <td className="rounded-r-xl px-3 py-2.5 text-right font-semibold tabular-nums">
                {row.payout ? formatTzs(row.payout) : <span className="font-normal text-muted-foreground">{row.multiplier === null && row.status === 'lost' ? 'Crashed' : '-'}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
