'use client'

import Link from 'next/link'
import { useState } from 'react'
import { GAME_MAX_STAKE, GAME_MIN_STAKE } from '@/lib/games/config'
import type { InstantGame, InstantResult } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { isInsufficientBalanceMessage, showInsufficientBalance } from '@/lib/insufficient-balance'
import { postGameAction } from '@/components/games/post-game-action'
import { useGameBalance } from '@/components/games/use-game-balance'

export function useInstantPlay(game: InstantGame, signedIn: boolean) {
  const { balance, refreshBalance } = useGameBalance(signedIn)
  const [stake, setStake] = useState(1000)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const stakeInvalid = !Number.isSafeInteger(stake) || stake < GAME_MIN_STAKE || stake > GAME_MAX_STAKE

  async function play(extra: Record<string, unknown> = {}): Promise<InstantResult | null> {
    if (stakeInvalid || pending) return null
    if (stake > balance) {
      showInsufficientBalance({ needed: stake, balance })
      return null
    }
    setPending(true)
    setMessage('')
    try {
      return await postGameAction<InstantResult>('/api/instant', { game, stake, idempotencyKey: crypto.randomUUID(), ...extra })
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Imeshindikana. Jaribu tena.'
      if (isInsufficientBalanceMessage(text)) showInsufficientBalance({ needed: stake, balance })
      else setMessage(text)
      void refreshBalance()
      return null
    } finally {
      setPending(false)
    }
  }

  return { balance, refreshBalance, stake, setStake, stakeInvalid, pending, message, setMessage, play }
}

export function SignInPrompt({ game, next }: { game: string; next: string }) {
  return (
    <section className="grid gap-4 rounded-2xl border border-border bg-card p-6 text-center">
      <p className="text-muted-foreground">Ingia ili kucheza {game} kwa pesa halisi kutoka pochi yako.</p>
      <Link href={`/auth?next=${next}`} className="mx-auto rounded-lg bg-primary px-5 py-3 font-bold text-primary-foreground">Ingia</Link>
    </section>
  )
}

export function StakeField({ id, stake, setStake, invalid, disabled }: { id: string; stake: number; setStake: (value: number) => void; invalid: boolean; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">Dau (TZS)</label>
      <div className="flex gap-2">
        <button type="button" disabled={disabled} onClick={() => setStake(Math.max(GAME_MIN_STAKE, Math.floor(stake / 2)))} className="min-h-11 rounded-lg border border-border px-3 text-sm font-bold hover:border-primary">½</button>
        <input id={id} type="number" inputMode="numeric" min={GAME_MIN_STAKE} max={GAME_MAX_STAKE} step={100} disabled={disabled} value={Number.isFinite(stake) ? stake : ''} onChange={(event) => setStake(Number(event.target.value))} aria-invalid={invalid} className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 tabular-nums" />
        <button type="button" disabled={disabled} onClick={() => setStake(Math.min(GAME_MAX_STAKE, stake * 2))} className="min-h-11 rounded-lg border border-border px-3 text-sm font-bold hover:border-primary">2×</button>
      </div>
      {invalid && <p className="text-xs text-crash">Dau liwe kati ya {formatMoney(GAME_MIN_STAKE)} na {formatMoney(GAME_MAX_STAKE)}.</p>}
    </div>
  )
}

export function GameHeader({ id, title, balance }: { id: string; title: string; balance: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      <p className="text-sm text-muted-foreground">Salio: <span className="font-bold tabular-nums text-foreground">{formatMoney(balance)}</span></p>
    </div>
  )
}

export function ResultLine({ result, stake }: { result: InstantResult | null; stake: number }) {
  if (!result) return null
  const won = result.multiplier >= 1
  return (
    <p role="status" className={`rounded-lg p-3 text-center text-sm font-bold ${won ? 'bg-primary/15 text-primary' : 'bg-crash/10 text-crash'}`}>
      {result.multiplier}× · {won ? `Umeshinda ${formatMoney(result.payout)}` : result.payout > 0 ? `Umerudishiwa ${formatMoney(result.payout)} kati ya ${formatMoney(stake)}` : `Umepoteza ${formatMoney(stake)}`}
    </p>
  )
}
