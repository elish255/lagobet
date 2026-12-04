'use client'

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

const AVATAR_COUNT = 17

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

export const AviatorBetsList = memo(function AviatorBetsList({ bets, betsCount, myHistory, signedIn }: Props) {
  const [tab, setTab] = useState<Tab>('all')
  const visibleCount = Math.max(betsCount, bets.length)
  const totalWin = bets.reduce((sum, bet) => sum + (bet.payout ?? 0), 0)
  const winningBets = bets.filter((bet) => bet.status === 'won').length
  const progressPercent = visibleCount > 0 ? Math.min(100, (winningBets / visibleCount) * 100) : 0
  const topWins = bets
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
                {bets.slice(0, 3).map((bet, index) => (
                  <PlayerAvatar key={`${bet.player}-${index}`} player={bet.player} size={30} />
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{winningBets}</span>/{visibleCount} Bets
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold tabular-nums text-foreground">{formatTzs(totalWin)}</p>
              <p className="text-xs text-muted-foreground">Total win TZS</p>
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
            rows={bets.map((bet, index) => ({ key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout, avatar: avatarForPlayer(bet.player), status: bet.status }))}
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
          rows={topWins.map((bet, index) => ({ key: `${bet.player}-${index}`, label: bet.player, stake: bet.stake, multiplier: bet.multiplier, payout: bet.payout, avatar: avatarForPlayer(bet.player), status: bet.status }))}
          empty="No wins in this round yet."
          labelHeader="Player"
        />
      ) : null}
    </section>
  )
})

type Row = { key: string; label: string; stake: number; multiplier: number | null; payout: number | null; avatar?: number; status?: 'active' | 'won' | 'lost' }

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
                  <span className="truncate">{row.label}</span>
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
