'use client'

import { useState } from 'react'
import { KENO_MAX_PICKS, KENO_NUMBERS, KENO_PAYTABLE, type InstantResult } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const NUMBERS = Array.from({ length: KENO_NUMBERS }, (_, index) => index + 1)

export function KenoGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('keno', signedIn)
  const [picks, setPicks] = useState<number[]>([])
  const [drawn, setDrawn] = useState<number[]>([])
  const [drawing, setDrawing] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Keno" next="/keno" />

  function toggle(value: number) {
    setDrawn([])
    setResult(null)
    setPicks((current) => (current.includes(value) ? current.filter((item) => item !== value) : current.length < KENO_MAX_PICKS ? [...current, value] : current))
  }

  function quickPick() {
    const pool = [...NUMBERS]
    const chosen: number[] = []
    const count = picks.length || 5
    const random = new Uint32Array(count)
    crypto.getRandomValues(random)
    for (let index = 0; index < count; index++) chosen.push(pool.splice(random[index] % pool.length, 1)[0])
    setDrawn([])
    setResult(null)
    setPicks(chosen)
  }

  async function draw() {
    setResult(null)
    setDrawn([])
    setDrawing(true)
    const outcome = await game.play({ picks })
    if (!outcome || !('drawn' in outcome.outcome)) {
      setDrawing(false)
      return
    }
    const numbers = outcome.outcome.drawn
    numbers.forEach((_, index) => window.setTimeout(() => setDrawn(numbers.slice(0, index + 1)), 120 * (index + 1)))
    window.setTimeout(() => {
      setDrawing(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 120 * numbers.length + 200)
  }

  const busy = game.pending || drawing
  const paytable = KENO_PAYTABLE[picks.length] ?? []
  const hits = drawn.filter((value) => picks.includes(value)).length

  return (
    <section aria-labelledby="keno-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="keno-heading" title="Keno" balance={game.balance} />

      <fieldset disabled={busy} className="flex flex-col gap-2">
        <legend className="flex w-full items-center justify-between pb-2 text-sm font-semibold">
          <span>Chagua namba 1–{KENO_MAX_PICKS} ({picks.length} zimechaguliwa)</span>
        </legend>
        <div className="grid grid-cols-8 gap-1.5">
          {NUMBERS.map((value) => {
            const picked = picks.includes(value)
            const isDrawn = drawn.includes(value)
            const state = picked && isDrawn ? 'border-primary bg-primary text-primary-foreground' : isDrawn ? 'border-crash bg-crash/20 text-foreground' : picked ? 'border-primary bg-primary/15 text-foreground' : 'border-border text-muted-foreground'
            return (
              <button key={value} type="button" aria-pressed={picked} aria-label={`Namba ${value}${isDrawn ? ', imetoka' : ''}`} onClick={() => toggle(value)} className={`aspect-square rounded-lg border text-sm font-bold tabular-nums transition ${state}`}>
                {value}
              </button>
            )
          })}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={quickPick} className="min-h-10 flex-1 rounded-lg border border-border text-sm font-bold hover:border-primary">Chagua kwa bahati</button>
          <button type="button" onClick={() => { setPicks([]); setDrawn([]); setResult(null) }} className="min-h-10 flex-1 rounded-lg border border-border text-sm font-bold hover:border-primary">Futa</button>
        </div>
      </fieldset>

      {picks.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Malipo kwa namba {picks.length} {drawn.length > 0 && `· umepata ${hits}`}</p>
          <ul className="flex flex-wrap gap-1.5">
            {paytable.map((multiplier, count) => multiplier > 0 && (
              <li key={count} className={`flex flex-col items-center rounded-lg border px-2.5 py-1 text-xs ${drawn.length > 0 && hits === count ? 'border-primary bg-primary/15' : 'border-border'}`}>
                <span className="text-muted-foreground">{count} sawa</span>
                <span className="font-bold tabular-nums">{multiplier}×</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <StakeField id="keno-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={draw} disabled={busy || game.stakeInvalid || picks.length === 0} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Inachezesha…' : picks.length === 0 ? 'Chagua namba kwanza' : `Chezesha · ${formatMoney(game.stake)}`}
      </button>
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
