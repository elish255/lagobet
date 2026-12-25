'use client'

import { useState } from 'react'
import { Rocket } from 'lucide-react'
import { LIMBO_MAX_TARGET, LIMBO_MIN_TARGET, type InstantResult } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const PRESETS = [1.5, 2, 5, 10, 100]

export function LimboGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('limbo', signedIn)
  const [target, setTarget] = useState(2)
  const [shown, setShown] = useState<number | null>(null)
  const [flying, setFlying] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)
  const roundedTarget = Math.round(target * 100) / 100
  const targetInvalid = !Number.isFinite(target) || roundedTarget < LIMBO_MIN_TARGET || roundedTarget > LIMBO_MAX_TARGET

  if (!signedIn) return <SignInPrompt game="Rocket Limbo" next="/limbo" />

  async function launch() {
    setResult(null)
    setShown(null)
    setFlying(true)
    const outcome = await game.play({ target: roundedTarget })
    if (!outcome || !('result' in outcome.outcome) || typeof outcome.outcome.result !== 'number') {
      setFlying(false)
      return
    }
    const landed = outcome.outcome.result
    window.setTimeout(() => {
      setShown(landed)
      setFlying(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 900)
  }

  const busy = game.pending || flying
  const won = shown !== null && shown >= roundedTarget

  return (
    <section aria-labelledby="limbo-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="limbo-heading" title="Rocket Limbo" balance={game.balance} />

      <div className="relative flex h-48 flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl bg-brand-deep" aria-live="polite">
        <Rocket aria-hidden="true" className={`size-12 text-primary transition-transform duration-700 ${flying ? '-translate-y-10 rotate-[-45deg] animate-pulse' : 'rotate-[-45deg]'}`} />
        <p className={`text-5xl font-black tabular-nums ${shown === null ? 'text-primary-foreground/60' : won ? 'text-primary' : 'text-crash'}`}>
          {flying ? '…' : shown === null ? '1.00×' : `${shown.toFixed(2)}×`}
        </p>
        <p className="text-xs font-semibold text-primary-foreground/70">Lengo: {roundedTarget.toFixed(2)}× · nafasi {(97 / Math.max(roundedTarget, 1)).toFixed(2)}%</p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="limbo-target" className="text-sm font-semibold">Lengo (×)</label>
        <input id="limbo-target" type="number" inputMode="decimal" min={LIMBO_MIN_TARGET} max={LIMBO_MAX_TARGET} step={0.01} disabled={busy} value={Number.isFinite(target) ? target : ''} onChange={(event) => setTarget(Number(event.target.value))} aria-invalid={targetInvalid} className="min-h-11 rounded-lg border border-border bg-background px-3 tabular-nums" />
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((value) => (
            <button key={value} type="button" disabled={busy} onClick={() => setTarget(value)} aria-pressed={roundedTarget === value} className={`min-h-9 rounded-full border px-3 text-xs font-bold ${roundedTarget === value ? 'border-primary bg-primary/15' : 'border-border'}`}>{value}×</button>
          ))}
        </div>
        {targetInvalid && <p className="text-xs text-crash">Lengo liwe kati ya {LIMBO_MIN_TARGET}× na {LIMBO_MAX_TARGET}×.</p>}
      </div>

      <StakeField id="limbo-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={launch} disabled={busy || game.stakeInvalid || targetInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Roketi inapaa…' : `Rusha · shinda ${formatMoney(Math.floor(game.stake * roundedTarget))}`}
      </button>
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
