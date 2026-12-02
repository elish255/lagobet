'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { drawCrashPoint, multiplierAt } from '@/lib/aviator'

const WAIT_MS = 4000
const CRASH_PAUSE_MS = 2500
const STARTING_BALANCE = 10000
const MIN_STAKE = 100
const MAX_STAKE = 50000
const CHART_POINTS = 60
const QUICK_STAKES = [500, 1000, 5000]

type Phase = 'waiting' | 'flying' | 'crashed'
type Bet = { amount: number }

const formatTzs = (value: number) => Math.round(value).toLocaleString('en-US')

export default function AviatorGame() {
  const [phase, setPhase] = useState<Phase>('waiting')
  const [multiplier, setMultiplier] = useState(1)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [countdown, setCountdown] = useState(WAIT_MS / 1000)
  const [balance, setBalance] = useState(STARTING_BALANCE)
  const [stakeInput, setStakeInput] = useState(String(QUICK_STAKES[1]))
  const [bet, setBet] = useState<Bet | null>(null)
  const [message, setMessage] = useState('Weka dau lako kabla ndege haijaanza.')
  const [history, setHistory] = useState<number[]>([])
  const crashPointRef = useRef(1)
  const startedAtRef = useRef(0)
  const betRef = useRef<Bet | null>(null)

  const stake = Math.floor(Number(stakeInput))
  const stakeError = !Number.isFinite(stake) || stake < MIN_STAKE
    ? `Dau ya chini ni TZS ${formatTzs(MIN_STAKE)}.`
    : stake > MAX_STAKE
      ? `Dau ya juu ni TZS ${formatTzs(MAX_STAKE)}.`
      : stake > balance
        ? 'Salio la demo halitoshi.'
        : ''

  useEffect(() => {
    if (phase !== 'waiting') return
    crashPointRef.current = drawCrashPoint()
    const started = Date.now()
    const interval = window.setInterval(() => {
      setCountdown(Math.max(0, Math.ceil((WAIT_MS - (Date.now() - started)) / 1000)))
    }, 200)
    const timeout = window.setTimeout(() => {
      startedAtRef.current = performance.now()
      setPhase('flying')
    }, WAIT_MS)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(timeout)
    }
  }, [phase])

  useEffect(() => {
    if (phase !== 'flying') return
    let frame = 0
    const tick = (now: number) => {
      const elapsed = now - startedAtRef.current
      const current = multiplierAt(elapsed)
      if (current >= crashPointRef.current) {
        const crashed = crashPointRef.current
        setMultiplier(crashed)
        setElapsedMs(elapsed)
        setHistory((items) => [crashed, ...items].slice(0, 12))
        if (betRef.current) {
          setMessage(`Ndege ilianguka kabla ya kutoa. Umepoteza TZS ${formatTzs(betRef.current.amount)}.`)
          betRef.current = null
          setBet(null)
        }
        setPhase('crashed')
        return
      }
      setMultiplier(current)
      setElapsedMs(elapsed)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [phase])

  useEffect(() => {
    if (phase !== 'crashed') return
    const timeout = window.setTimeout(() => {
      setMultiplier(1)
      setElapsedMs(0)
      setPhase('waiting')
      setMessage('Weka dau lako kabla ndege haijaanza.')
    }, CRASH_PAUSE_MS)
    return () => window.clearTimeout(timeout)
  }, [phase])

  function placeBet() {
    if (phase !== 'waiting' || bet || stakeError) return
    const placed = { amount: stake }
    betRef.current = placed
    setBet(placed)
    setBalance((current) => current - stake)
    setMessage('Dau yako imewekwa. Toa kabla ndege haijaanguka.')
  }

  function cashOut() {
    const active = betRef.current
    if (phase !== 'flying' || !active) return
    const cashoutMultiplier = Math.min(multiplierAt(performance.now() - startedAtRef.current), crashPointRef.current)
    const payout = Math.floor(active.amount * cashoutMultiplier)
    betRef.current = null
    setBet(null)
    setBalance((current) => current + payout)
    setMessage(`Umetoa kwa ${cashoutMultiplier.toFixed(2)}x na umepata TZS ${formatTzs(payout)}.`)
  }

  function resetDemoBalance() {
    if (bet) return
    setBalance(STARTING_BALANCE)
    setMessage(`Salio la demo limewekwa upya kuwa TZS ${formatTzs(STARTING_BALANCE)}.`)
  }

  const curve = useMemo(() => {
    const peak = Math.max(multiplier, 2)
    return Array.from({ length: CHART_POINTS }, (_, index) => {
      const time = (elapsedMs * index) / (CHART_POINTS - 1)
      const value = multiplierAt(time)
      const x = (index / (CHART_POINTS - 1)) * 100
      const y = Math.min(100, Math.max(0, 100 - ((value - 1) / (peak - 1)) * 100))
      return `${x.toFixed(2)},${y.toFixed(2)}`
    }).join(' ')
  }, [elapsedMs, multiplier])

  const multiplierTone = phase === 'crashed' ? 'text-destructive' : 'text-primary'
  const canBet = phase === 'waiting' && !bet && !stakeError
  const canCashOut = phase === 'flying' && Boolean(bet)

  return (
    <section aria-labelledby="aviator-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 id="aviator-title" className="text-balance text-3xl font-semibold text-foreground">Aviator demo</h1>
        <p className="text-pretty text-muted-foreground">
          Mchezo huu unatumia salio la kubuni. Hakuna pesa halisi inayotumika.
        </p>
      </div>

      <div className="relative flex h-72 flex-col justify-between overflow-hidden rounded-xl border border-border bg-card p-5">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-primary" aria-hidden="true">
          <polyline points={curve} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="relative flex items-center justify-between gap-4">
          <span className="text-sm text-muted-foreground">
            {phase === 'waiting' ? `Raundi inaanza baada ya ${countdown}s` : phase === 'flying' ? 'Ndege inaruka' : 'Raundi imeisha'}
          </span>
        </div>
        <p className={`relative text-6xl font-semibold tabular-nums ${multiplierTone}`}>
          {multiplier.toFixed(2)}x
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-2">
          <label htmlFor="aviator-stake" className="text-sm font-medium text-foreground">Kiasi cha dau (TZS)</label>
          <input
            id="aviator-stake"
            type="number"
            inputMode="numeric"
            min={MIN_STAKE}
            max={MAX_STAKE}
            value={stakeInput}
            onChange={(event) => setStakeInput(event.target.value)}
            disabled={phase !== 'waiting' || Boolean(bet)}
            className="h-11 rounded-lg border border-border bg-background px-3 text-foreground disabled:opacity-60"
          />
          <div className="flex flex-wrap gap-2">
            {QUICK_STAKES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setStakeInput(String(value))}
                disabled={phase !== 'waiting' || Boolean(bet)}
                className="rounded-full border border-border px-3 py-1 text-sm text-foreground hover:border-primary disabled:opacity-50"
              >
                {formatTzs(value)}
              </button>
            ))}
          </div>
          {stakeError ? <p className="text-sm text-destructive">{stakeError}</p> : null}
        </div>

        {canCashOut ? (
          <button
            type="button"
            onClick={cashOut}
            className="h-12 rounded-lg bg-primary font-semibold text-primary-foreground"
          >
            Toa sasa TZS {formatTzs(Math.floor((bet?.amount ?? 0) * multiplier))}
          </button>
        ) : (
          <button
            type="button"
            onClick={placeBet}
            disabled={!canBet}
            className="h-12 rounded-lg bg-primary font-semibold text-primary-foreground disabled:opacity-50"
          >
            {bet ? 'Dau imewekwa' : phase === 'flying' ? 'Subiri raundi inayofuata' : 'Weka dau'}
          </button>
        )}

        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>

        <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
          <div>
            <p className="text-sm text-muted-foreground">Salio la demo</p>
            <p className="text-lg font-semibold tabular-nums text-foreground">TZS {formatTzs(balance)}</p>
          </div>
          <button
            type="button"
            onClick={resetDemoBalance}
            disabled={Boolean(bet)}
            className="rounded-lg border border-border px-3 py-2 text-sm text-foreground disabled:opacity-50"
          >
            Weka upya salio
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Raundi za hivi karibuni</h2>
        <ul className="flex flex-wrap gap-2">
          {history.length === 0 ? (
            <li className="text-sm text-muted-foreground">Bado hakuna raundi.</li>
          ) : history.map((value, index) => (
            <li
              key={`${value}-${index}`}
              className={`rounded-full border border-border px-3 py-1 text-sm tabular-nums ${value >= 2 ? 'text-primary' : 'text-muted-foreground'}`}
            >
              {value.toFixed(2)}x
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
