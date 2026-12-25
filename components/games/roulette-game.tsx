'use client'

import { useState } from 'react'
import { rouletteColor, type InstantResult, type RouletteBetType } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

type Bet = { type: RouletteBetType; value?: number }

const OUTSIDE_BETS: { bet: Bet; label: string; pays: number }[] = [
  { bet: { type: 'red' }, label: 'Nyekundu', pays: 2 },
  { bet: { type: 'black' }, label: 'Nyeusi', pays: 2 },
  { bet: { type: 'odd' }, label: 'Witiri', pays: 2 },
  { bet: { type: 'even' }, label: 'Shufwa', pays: 2 },
  { bet: { type: 'low' }, label: '1–18', pays: 2 },
  { bet: { type: 'high' }, label: '19–36', pays: 2 },
  { bet: { type: 'dozen', value: 1 }, label: '1–12', pays: 3 },
  { bet: { type: 'dozen', value: 2 }, label: '13–24', pays: 3 },
  { bet: { type: 'dozen', value: 3 }, label: '25–36', pays: 3 },
]

const sameBet = (left: Bet, right: Bet) => left.type === right.type && left.value === right.value
const numberClass = (value: number) => {
  const color = rouletteColor(value)
  return color === 'green' ? 'bg-brand-text text-primary-foreground' : color === 'red' ? 'bg-crash text-primary-foreground' : 'bg-foreground text-background'
}
const betLabel = (bet: Bet) => (bet.type === 'number' ? `Namba ${bet.value}` : OUTSIDE_BETS.find((item) => sameBet(item.bet, bet))?.label ?? '')

export function RouletteGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('roulette', signedIn)
  const [bet, setBet] = useState<Bet>({ type: 'red' })
  const [landed, setLanded] = useState<number | null>(null)
  const [history, setHistory] = useState<number[]>([])
  const [spinning, setSpinning] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Roulette" next="/roulette" />

  async function spin() {
    setResult(null)
    setSpinning(true)
    const outcome = await game.play(bet.value === undefined ? { type: bet.type } : { type: bet.type, value: bet.value })
    if (!outcome || !('number' in outcome.outcome)) {
      setSpinning(false)
      return
    }
    const number = outcome.outcome.number
    window.setTimeout(() => {
      setLanded(number)
      setHistory((items) => [number, ...items].slice(0, 12))
      setSpinning(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 1500)
  }

  const busy = game.pending || spinning

  return (
    <section aria-labelledby="roulette-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="roulette-heading" title="Roulette" balance={game.balance} />

      <div className="flex items-center gap-4 rounded-2xl bg-brand-deep p-4" aria-live="polite">
        <span className={`grid size-20 shrink-0 place-items-center rounded-full border-4 border-brand-gold text-3xl font-black tabular-nums ${spinning ? 'animate-spin bg-card text-foreground' : landed === null ? 'bg-card text-muted-foreground' : numberClass(landed)}`}>
          {spinning ? '' : landed ?? '–'}
        </span>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-sm font-semibold text-primary-foreground">Dau: {betLabel(bet)}</p>
          <ul className="flex flex-wrap gap-1" aria-label="Matokeo ya karibuni">
            {history.map((value, index) => (
              <li key={index} className={`grid size-6 place-items-center rounded text-[10px] font-bold tabular-nums ${numberClass(value)}`}>{value}</li>
            ))}
          </ul>
        </div>
      </div>

      <fieldset disabled={busy} className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-semibold">Namba moja (inalipa 36×)</legend>
        <div className="grid grid-cols-[auto_1fr] gap-1">
          <button type="button" aria-pressed={sameBet(bet, { type: 'number', value: 0 })} onClick={() => setBet({ type: 'number', value: 0 })} className={`w-9 rounded text-sm font-bold ${numberClass(0)} ${sameBet(bet, { type: 'number', value: 0 }) ? 'ring-2 ring-primary ring-offset-2 ring-offset-card' : ''}`}>0</button>
          <div className="grid grid-cols-12 gap-1">
            {Array.from({ length: 36 }, (_, index) => {
              const column = Math.floor(index / 3)
              const value = column * 3 + (3 - (index % 3))
              const selected = sameBet(bet, { type: 'number', value })
              return (
                <button key={value} type="button" aria-pressed={selected} onClick={() => setBet({ type: 'number', value })} style={{ gridColumn: column + 1, gridRow: (index % 3) + 1 }} className={`min-h-9 rounded text-xs font-bold tabular-nums ${numberClass(value)} ${selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-card' : ''}`}>
                  {value}
                </button>
              )
            })}
          </div>
        </div>
      </fieldset>

      <fieldset disabled={busy} className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-semibold">Madau ya nje</legend>
        <div className="grid grid-cols-3 gap-2">
          {OUTSIDE_BETS.map((item) => {
            const selected = sameBet(bet, item.bet)
            return (
              <button key={item.label} type="button" aria-pressed={selected} onClick={() => setBet(item.bet)} className={`flex min-h-12 flex-col items-center justify-center rounded-lg border text-sm font-bold ${selected ? 'border-primary bg-primary/15' : 'border-border'}`}>
                {item.label}
                <span className="text-xs font-semibold text-muted-foreground">{item.pays}×</span>
              </button>
            )
          })}
        </div>
      </fieldset>

      <StakeField id="roulette-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={spin} disabled={busy || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Inazunguka…' : `Zungusha · ${formatMoney(game.stake)}`}
      </button>
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
