'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { isInsufficientBalanceMessage, showInsufficientBalance } from '@/lib/insufficient-balance'
import {
  AVIATOR_MAX_AUTO,
  AVIATOR_MAX_STAKE,
  AVIATOR_MIN_AUTO,
  AVIATOR_MIN_STAKE,
  formatTzs,
  type AviatorMyBet,
  type AviatorPhase,
} from '@/lib/aviator'

const QUICK_STAKES = [500, 1000, 2000, 5000]
const ACTION_CLASS = 'flex h-14 w-full shrink-0 flex-col items-center justify-center rounded-xl sm:w-44 sm:self-stretch sm:h-auto'
const WIN_TOAST_MS = 4000

type Props = {
  slot: 1 | 2
  roundId: number | null
  phase: AviatorPhase
  multiplier: number
  bet: AviatorMyBet | undefined
  signedIn: boolean
  balance: number
  onChanged: () => void
}

async function postBetAction(payload: Record<string, unknown>) {
  const response = await fetch('/api/aviator/bets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Imeshindikana. Jaribu tena.')
  return data
}

export function AviatorBetPanel({ slot, roundId, phase, multiplier, bet, signedIn, balance, onChanged }: Props) {
  const [stake, setStake] = useState(1000)
  const [autoEnabled, setAutoEnabled] = useState(false)
  const [autoValue, setAutoValue] = useState('2.00')
  const [queued, setQueued] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [winToast, setWinToast] = useState<{ multiplier: number; payout: number } | null>(null)

  const autoNumber = Number(autoValue)
  const autoInvalid = autoEnabled && (!Number.isFinite(autoNumber) || autoNumber < AVIATOR_MIN_AUTO || autoNumber > AVIATOR_MAX_AUTO)
  const stakeInvalid = !Number.isSafeInteger(stake) || stake < AVIATOR_MIN_STAKE || stake > AVIATOR_MAX_STAKE
  const locked = Boolean(bet) || queued || pending

  useEffect(() => {
    if (!winToast) return
    const timer = window.setTimeout(() => setWinToast(null), WIN_TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [winToast])

  async function placeBet(targetRoundId: number) {
    if (stakeInvalid || autoInvalid) return
    if (stake > balance) {
      setQueued(false)
      showInsufficientBalance({ needed: stake, balance })
      return
    }
    setPending(true)
    setMessage('')
    try {
      await postBetAction({
        action: 'place',
        roundId: targetRoundId,
        slot,
        stake,
        autoCashout: autoEnabled ? Math.round(autoNumber * 100) / 100 : null,
        idempotencyKey: crypto.randomUUID(),
      })
      onChanged()
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Imeshindikana kuweka dau.'
      if (isInsufficientBalanceMessage(text)) showInsufficientBalance({ needed: stake, balance })
      else setMessage(text)
    } finally {
      setPending(false)
    }
  }

  useEffect(() => {
    if (!queued || phase !== 'betting' || roundId === null || bet || pending) return
    setQueued(false)
    void placeBet(roundId)
    // placeBet reads the latest stake and auto settings when the next round opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued, phase, roundId, bet, pending])

  async function runBetAction(action: 'cancel' | 'cashout') {
    if (!bet) return
    setPending(true)
    setMessage('')
    try {
      const result = await postBetAction({ action, betId: bet.id })
      if (action === 'cashout' && typeof result.payout === 'number') {
        setMessage(`Umetoa kwa ${Number(result.multiplier).toFixed(2)}x na kushinda TZS ${formatTzs(result.payout)}.`)
        setWinToast({ multiplier: Number(result.multiplier), payout: result.payout })
      }
      onChanged()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Imeshindikana.')
      onChanged()
    } finally {
      setPending(false)
    }
  }

  function adjustStake(delta: number) {
    setStake((current) => Math.min(AVIATOR_MAX_STAKE, Math.max(AVIATOR_MIN_STAKE, (Number.isFinite(current) ? current : 0) + delta)))
  }

  let action: React.ReactNode
  if (!signedIn) {
    action = (
      <Link href="/auth?next=/aviator" className={`${ACTION_CLASS} bg-primary text-base font-bold uppercase text-primary-foreground`}>
        Login to play
      </Link>
    )
  } else if (bet?.status === 'active' && phase === 'flying') {
    action = (
      <button type="button" onClick={() => runBetAction('cashout')} disabled={pending} className={`${ACTION_CLASS} bg-khaki text-primary-foreground disabled:opacity-70`}>
        <span className="text-sm font-semibold uppercase">Toa</span>
        <span className="text-xl font-bold tabular-nums">TZS {formatTzs(bet.stake * multiplier)}</span>
      </button>
    )
  } else if (bet?.status === 'active') {
    action = (
      <button type="button" onClick={() => runBetAction('cancel')} disabled={pending || phase !== 'betting'} className={`${ACTION_CLASS} bg-crash text-foreground disabled:opacity-70`}>
        <span className="text-lg font-bold">Ghairi</span>
        <span className="text-xs">Inasubiri ndege kuruka</span>
      </button>
    )
  } else if (bet?.status === 'won') {
    action = (
      <div className={`${ACTION_CLASS} bg-primary text-primary-foreground`}>
        <span className="text-sm font-semibold">Umeshinda {bet.multiplier?.toFixed(2)}x</span>
        <span className="text-xl font-bold tabular-nums">TZS {formatTzs(bet.payout ?? 0)}</span>
      </div>
    )
  } else if (bet?.status === 'lost') {
    action = (
      <div className={`${ACTION_CLASS} border border-border text-muted-foreground`}>
        Dau limepotea raundi hii
      </div>
    )
  } else if (queued) {
    action = (
      <button type="button" onClick={() => setQueued(false)} className={`${ACTION_CLASS} bg-crash text-foreground`}>
        <span className="text-lg font-bold">Ghairi</span>
        <span className="text-xs">Inasubiri raundi ijayo</span>
      </button>
    )
  } else {
    const nextRound = phase !== 'betting'
    action = (
      <button
        type="button"
        onClick={() => (nextRound ? setQueued(true) : roundId !== null && placeBet(roundId))}
        disabled={pending || stakeInvalid || autoInvalid}
        className={`${ACTION_CLASS} bg-primary text-primary-foreground disabled:opacity-60`}
      >
        <span className="text-sm font-semibold uppercase">{nextRound ? 'Weka dau · raundi ijayo' : 'Bet'}</span>
        <span className="text-xl font-bold tabular-nums">TZS {formatTzs(Number.isFinite(stake) ? stake : 0)}</span>
      </button>
    )
  }

  const stakeId = `aviator-stake-${slot}`
  const autoToggleId = `aviator-auto-toggle-${slot}`
  const autoId = `aviator-auto-${slot}`

  return (
    <section aria-label={`Bet ${slot}`} className="flex flex-col gap-3 rounded-2xl bg-card p-4 sm:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex h-11 items-center gap-1 rounded-full bg-background px-1">
          <label htmlFor={stakeId} className="sr-only">Stake for bet {slot} (TSh)</label>
          <button type="button" onClick={() => adjustStake(-500)} disabled={locked} aria-label={`Decrease stake for bet ${slot}`} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-foreground disabled:opacity-50">
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <input
            id={stakeId}
            type="number"
            inputMode="numeric"
            min={AVIATOR_MIN_STAKE}
            max={AVIATOR_MAX_STAKE}
            value={Number.isFinite(stake) ? stake : ''}
            onChange={(event) => setStake(Math.floor(Number(event.target.value)))}
            disabled={locked}
            className="w-full min-w-0 bg-transparent text-center text-lg font-bold tabular-nums text-foreground outline-none disabled:opacity-60"
          />
          <button type="button" onClick={() => adjustStake(500)} disabled={locked} aria-label={`Increase stake for bet ${slot}`} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-foreground disabled:opacity-50">
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {QUICK_STAKES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStake(value)}
              disabled={locked}
              className="rounded-full bg-background py-1.5 text-xs font-semibold tabular-nums text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              {formatTzs(value)}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <label htmlFor={autoToggleId} className="whitespace-nowrap">Auto cash out at</label>
          <label className="flex h-8 w-24 cursor-pointer items-center justify-center rounded-full bg-background text-sm font-semibold tabular-nums text-muted-foreground">
            <input
              id={autoToggleId}
              type="checkbox"
              checked={autoEnabled}
              onChange={(event) => setAutoEnabled(event.target.checked)}
              disabled={locked}
              className="sr-only"
            />
            {autoEnabled ? (
              <>
                <label htmlFor={autoId} className="sr-only">Auto cash out multiplier</label>
                <input
                  id={autoId}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={AVIATOR_MIN_AUTO}
                  max={AVIATOR_MAX_AUTO}
                  value={autoValue}
                  onChange={(event) => setAutoValue(event.target.value)}
                  disabled={locked}
                  className="w-full bg-transparent text-center text-foreground outline-none disabled:opacity-50"
                />
              </>
            ) : (
              'off'
            )}
          </label>
        </div>
      </div>

      {action}

      {autoInvalid ? <p className="text-sm text-crash sm:col-span-2">Auto cashout iwe kati ya {AVIATOR_MIN_AUTO}x na {AVIATOR_MAX_AUTO}x.</p> : null}
      {stakeInvalid ? <p className="text-sm text-crash">Dau liwe kati ya TZS {formatTzs(AVIATOR_MIN_STAKE)} na TZS {formatTzs(AVIATOR_MAX_STAKE)}.</p> : null}
      {message ? <p role="status" className="text-sm text-muted-foreground">{message}</p> : null}

      {winToast ? (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-primary bg-card p-4 shadow-lg"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Umeshinda</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-foreground">TZS {formatTzs(winToast.payout)}</p>
              <p className="mt-1 text-sm text-muted-foreground">Umetoa kwa {winToast.multiplier.toFixed(2)}x.</p>
            </div>
            <button
              type="button"
              onClick={() => setWinToast(null)}
              aria-label="Funga arifa ya ushindi"
              className="shrink-0 rounded-full p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
