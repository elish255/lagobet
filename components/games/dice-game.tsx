'use client'

import Link from 'next/link'
import { useState } from 'react'
import { DICE_MAX_TARGET, DICE_MIN_TARGET, GAME_MAX_STAKE, GAME_MIN_STAKE } from '@/lib/games/config'
import { formatMoney } from '@/lib/wallet'
import { isInsufficientBalanceMessage, showInsufficientBalance } from '@/lib/insufficient-balance'
import { postGameAction } from '@/components/games/post-game-action'
import { useGameBalance } from '@/components/games/use-game-balance'

type DiceDirection = 'under' | 'over'

type DiceResult = {
  roll: number
  win: boolean
  multiplier: number
  payout: number
  balance: number
}

const MAX_PAYOUT_TZS = 50_000_000

export function DiceGame({ signedIn }: { signedIn: boolean }) {
  const { balance, refreshBalance } = useGameBalance(signedIn)
  const [stake, setStake] = useState(1000)
  const [target, setTarget] = useState(50)
  const [direction, setDirection] = useState<DiceDirection>('under')
  const [result, setResult] = useState<DiceResult | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  const winChance = direction === 'under' ? target : 100 - target
  const multiplier = Math.floor((99 / winChance) * 100) / 100
  const potentialPayout = Math.min(Math.floor(stake * multiplier), MAX_PAYOUT_TZS)
  const stakeInvalid = !Number.isSafeInteger(stake) || stake < GAME_MIN_STAKE || stake > GAME_MAX_STAKE

  async function roll() {
    if (stakeInvalid || pending) return
    if (stake > balance) {
      showInsufficientBalance({ needed: stake, balance })
      return
    }

    setPending(true)
    setMessage('')
    try {
      const data = await postGameAction<DiceResult>('/api/dice', {
        stake,
        target,
        direction,
        idempotencyKey: crypto.randomUUID(),
      })
      setResult(data)
      void refreshBalance()
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Imeshindikana. Jaribu tena.'
      if (isInsufficientBalanceMessage(text)) showInsufficientBalance({ needed: stake, balance })
      else setMessage(text)
      void refreshBalance()
    } finally {
      setPending(false)
    }
  }

  if (!signedIn) {
    return (
      <section className="grid gap-4 rounded-2xl border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">Ingia ili kucheza Dice kwa pesa halisi kutoka pochi yako.</p>
        <Link href="/auth?next=/dice" className="mx-auto rounded-lg bg-primary px-5 py-3 font-bold text-primary-foreground">
          Ingia
        </Link>
      </section>
    )
  }

  return (
    <section aria-labelledby="dice-heading" className="grid gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="dice-heading" className="text-lg font-bold">Cheza Dice</h2>
        <p className="text-sm text-muted-foreground">
          Salio: <span className="font-bold text-foreground tabular-nums">{formatMoney(balance)}</span>
        </p>
      </div>

      <div className="grid gap-2">
        <label htmlFor="dice-stake" className="text-sm font-semibold">Dau (TZS)</label>
        <input
          id="dice-stake"
          type="number"
          inputMode="numeric"
          min={GAME_MIN_STAKE}
          max={GAME_MAX_STAKE}
          step={100}
          value={Number.isFinite(stake) ? stake : ''}
          onChange={(event) => setStake(Number(event.target.value))}
          aria-invalid={stakeInvalid}
          className="min-h-11 rounded-lg border border-border bg-background px-3 text-foreground tabular-nums aria-[invalid=true]:border-destructive"
        />
      </div>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">Lengo</legend>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setDirection('under')}
            aria-pressed={direction === 'under'}
            className={`min-h-11 rounded-lg border font-bold transition ${direction === 'under' ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}
          >
            Chini ya {target}
          </button>
          <button
            type="button"
            onClick={() => setDirection('over')}
            aria-pressed={direction === 'over'}
            className={`min-h-11 rounded-lg border font-bold transition ${direction === 'over' ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}
          >
            Juu ya {target}
          </button>
        </div>
        <input
          type="range"
          min={DICE_MIN_TARGET}
          max={DICE_MAX_TARGET}
          value={target}
          onChange={(event) => setTarget(Number(event.target.value))}
          aria-label="Lengo la namba"
          aria-valuetext={`${direction === 'under' ? 'chini ya' : 'juu ya'} ${target}`}
          className="accent-primary"
        />
      </fieldset>

      <dl className="grid grid-cols-3 gap-2 rounded-lg bg-background p-3 text-center text-sm">
        <div>
          <dt className="text-muted-foreground">Nafasi</dt>
          <dd className="font-bold tabular-nums">{winChance}%</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Kizidishi</dt>
          <dd className="font-bold tabular-nums">{multiplier.toFixed(2)}x</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Ushindi</dt>
          <dd className="font-bold tabular-nums">{formatMoney(potentialPayout)}</dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={roll}
        disabled={stakeInvalid || pending}
        className="min-h-12 rounded-lg bg-primary px-4 font-black uppercase text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
      >
        {pending ? 'Inacheza...' : 'Cheza'}
      </button>

      {message && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {message}
        </p>
      )}

      {result && (
        <div role="status" className="grid gap-2 rounded-lg border border-border bg-background p-4">
          <p className="text-sm text-muted-foreground">Namba iliyotoka</p>
          <p className="text-3xl font-black tabular-nums">{result.roll.toFixed(2)}</p>
          <div className="relative h-2 rounded-full bg-card" aria-hidden="true">
            <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" style={{ left: `${result.roll}%` }} />
          </div>
          <p className={`font-bold ${result.win ? 'text-primary' : 'text-destructive'}`}>
            {result.win ? `Umeshinda TZS ${formatMoney(result.payout).replace('TZS ', '')}` : 'Umepoteza dau hili'}
          </p>
        </div>
      )}
    </section>
  )
}
