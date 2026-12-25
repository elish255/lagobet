'use client'

import { useState } from 'react'
import { WHEEL_SEGMENTS, type InstantResult } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const SEGMENT_DEG = 360 / WHEEL_SEGMENTS.length
const colorFor = (value: number) => (value === 0 ? 'var(--background)' : value >= 5 ? 'var(--primary)' : value >= 2 ? 'var(--crash)' : 'var(--muted)')
const wheelGradient = `conic-gradient(${WHEEL_SEGMENTS.map((value, index) => `${colorFor(value)} ${index * SEGMENT_DEG}deg ${(index + 1) * SEGMENT_DEG}deg`).join(', ')})`
const LEGEND = [...new Set(WHEEL_SEGMENTS)].sort((a, b) => b - a).map((value) => ({ value, count: WHEEL_SEGMENTS.filter((item) => item === value).length }))

export function WheelGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('wheel', signedIn)
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Lucky Wheel" next="/wheel" />

  async function spin() {
    setResult(null)
    setSpinning(true)
    const outcome = await game.play()
    if (!outcome || !('index' in outcome.outcome)) {
      setSpinning(false)
      return
    }
    const target = 360 - (outcome.outcome.index * SEGMENT_DEG + SEGMENT_DEG / 2)
    setRotation((current) => current - (current % 360) + 360 * 5 + target)
    window.setTimeout(() => {
      setSpinning(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 3200)
  }

  const busy = game.pending || spinning

  return (
    <section aria-labelledby="wheel-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="wheel-heading" title="Lucky Wheel" balance={game.balance} />

      <div className="relative mx-auto aspect-square w-full max-w-xs">
        <span aria-hidden="true" className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1 border-x-[12px] border-t-[20px] border-x-transparent border-t-foreground" />
        <div
          aria-hidden="true"
          className="relative size-full rounded-full border-4 border-border transition-transform duration-[3000ms] ease-[cubic-bezier(0.15,0.85,0.25,1)] motion-reduce:duration-0"
          style={{ background: wheelGradient, transform: `rotate(${rotation}deg)` }}
        >
          {WHEEL_SEGMENTS.map((value, index) => (
            <span key={index} className="absolute left-1/2 top-1/2 h-1/2 w-0 origin-top" style={{ transform: `rotate(${index * SEGMENT_DEG + SEGMENT_DEG / 2 + 180}deg)` }}>
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[10px] font-black tabular-nums text-foreground">{value}×</span>
            </span>
          ))}
          <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-border bg-card text-xs font-black">SPIN</span>
        </div>
      </div>

      <ul className="flex flex-wrap justify-center gap-2 text-xs" aria-label="Malipo ya gurudumu">
        {LEGEND.map((item) => (
          <li key={item.value} className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
            <span className="size-2.5 rounded-full border border-border" style={{ background: colorFor(item.value) }} />
            <span className="font-bold tabular-nums">{item.value}×</span>
            <span className="text-muted-foreground">{item.count}/{WHEEL_SEGMENTS.length}</span>
          </li>
        ))}
      </ul>

      <StakeField id="wheel-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={spin} disabled={busy || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Inazunguka…' : `Zungusha · ${formatMoney(game.stake)}`}
      </button>
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
