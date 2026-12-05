'use client'

import type { AdminAviatorBet, AdminAviatorRound } from '@/components/admin-dashboard'

const money = (amount: number) => `TZS ${Math.floor(amount).toLocaleString('sw-TZ')}`
const dateTime = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' })
const shortHash = (hash: string) => `${hash.slice(0, 10)}…${hash.slice(-6)}`
const betStatusLabel: Record<string, string> = { active: 'Inaendelea', won: 'Ameshinda', lost: 'Amepoteza', cancelled: 'Imeghairiwa' }

export default function AdminAviatorPanel({ rounds, bets }: { rounds: AdminAviatorRound[]; bets: AdminAviatorBet[] }) {
  const countedBets = bets.filter((bet) => bet.status !== 'cancelled')
  const totalStake = countedBets.reduce((sum, bet) => sum + bet.stake_tzs, 0)
  const totalPayout = countedBets.reduce((sum, bet) => sum + (bet.payout_tzs ?? 0), 0)
  const houseResult = totalStake - totalPayout
  const settledRounds = rounds.filter((round) => round.settled)
  const averageCrash = settledRounds.length > 0 ? settledRounds.reduce((sum, round) => sum + round.crash_point, 0) / settledRounds.length : 0

  const stats = [
    { label: 'Raundi zilizoisha', value: String(settledRounds.length) },
    { label: 'Wastani wa crash', value: `${averageCrash.toFixed(2)}x` },
    { label: 'Dau zilizowekwa', value: String(countedBets.length) },
    { label: 'Jumla ya dau', value: money(totalStake) },
    { label: 'Faida ya nyumba', value: money(houseResult) },
  ]

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Muhtasari wa Aviator</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Takwimu zinatokana na raundi 50 na dau 100 za hivi karibuni. Sauti za ndege zinasimamiwa kwenye sehemu ya Deposit &amp; milio.</p>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-lg border border-border bg-background p-4">
              <dt className="text-sm font-semibold text-muted-foreground">{stat.label}</dt>
              <dd className="mt-2 text-xl font-black tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Raundi za hivi karibuni</h2>
        {rounds.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Bado hakuna raundi za Aviator.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th scope="col" className="px-3 py-3 font-semibold">Raundi</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Crash</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Hali</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Imeanza</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Seed hash</th>
                </tr>
              </thead>
              <tbody>
                {rounds.map((round) => (
                  <tr key={round.id} className="border-b border-border">
                    <td className="px-3 py-3 font-bold">#{round.id}</td>
                    <td className="px-3 py-3 font-black tabular-nums">{round.crash_point.toFixed(2)}x</td>
                    <td className="px-3 py-3">{round.settled ? 'Imeisha' : 'Inaendelea'}</td>
                    <td className="px-3 py-3 text-muted-foreground">{dateTime(round.starts_at)}</td>
                    <td className="px-3 py-3 font-mono text-xs text-muted-foreground">{shortHash(round.seed_hash)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Dau za hivi karibuni</h2>
        {bets.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Bado hakuna dau za Aviator.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th scope="col" className="px-3 py-3 font-semibold">Mchezaji</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Raundi</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Dau</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Auto cashout</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Cashout</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Malipo</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Hali</th>
                </tr>
              </thead>
              <tbody>
                {bets.map((bet) => (
                  <tr key={bet.id} className="border-b border-border">
                    <td className="px-3 py-3 font-bold">@{bet.player}</td>
                    <td className="px-3 py-3 text-muted-foreground">#{bet.round_id}</td>
                    <td className="px-3 py-3 tabular-nums">{money(bet.stake_tzs)}</td>
                    <td className="px-3 py-3 tabular-nums">{bet.auto_cashout === null ? '—' : `${bet.auto_cashout.toFixed(2)}x`}</td>
                    <td className="px-3 py-3 tabular-nums">{bet.cashout_multiplier === null ? '—' : `${bet.cashout_multiplier.toFixed(2)}x`}</td>
                    <td className="px-3 py-3 tabular-nums">{bet.payout_tzs === null ? '—' : money(bet.payout_tzs)}</td>
                    <td className="px-3 py-3">{betStatusLabel[bet.status] ?? bet.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
