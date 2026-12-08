'use client'

import { useState } from 'react'
import { PLINKO_ROWS, PLINKO_TABLES, type InstantResult, type PlinkoRisk } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const STEP_MS = 140
const RISKS: { id: PlinkoRisk; label: string }[] = [
  { id: 'low', label: 'Chini' },
  { id: 'medium', label: 'Kati' },
  { id: 'high', label: 'Juu' },
]
const SLOTS = PLINKO_ROWS + 1
const slotTone = (value: number) => (value >= 10 ? 'bg-primary text-primary-foreground' : value >= 1 ? 'bg-muted text-foreground' : 'bg-background text-muted-foreground')

export function PlinkoGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('plinko', signedIn)
  const [risk, setRisk] = useState<PlinkoRisk>('medium')
  const [ball, setBall] = useState<{ row: number; offset: number } | null>(null)
  const [landedSlot, setLandedSlot] = useState<number | null>(null)
  const [dropping, setDropping] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)
  const table = PLINKO_TABLES[risk]

  if (!signedIn) return <SignInPrompt game="Plinko" next="/plinko" />

  async function drop() {
    setResult(null)
    setLandedSlot(null)
    setDropping(true)
    const outcome = await game.play({ risk })
    if (!outcome || !('path' in outcome.outcome)) {
      setDropping(false)
      return
    }
    const { path, slot } = outcome.outcome
    let offset = 0
    setBall({ row: 0, offset: 0 })
    path.forEach((bit, index) => {
      window.setTimeout(() => {
        offset += bit
        setBall({ row: index + 1, offset })
      }, STEP_MS * (index + 1))
    })
    window.setTimeout(() => {
      setLandedSlot(slot)
      setDropping(false)
      setResult(outcome)
      void game.refreshBalance()
    }, STEP_MS * (path.length + 1))
  }

  const busy = game.pending || dropping
  const ballLeft = ball ? 50 + (ball.offset - ball.row / 2) * (100 / SLOTS) : 50
  const ballTop = ball ? (ball.row / (PLINKO_ROWS + 1)) * 100 : 0

  return (
    <section aria-labelledby="plinko-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="plinko-heading" title="Plinko" balance={game.balance} />

      <div className="flex flex-col gap-2">
        <div className="relative aspect-[13/11] w-full" aria-hidden="true">
          {Array.from({ length: PLINKO_ROWS }, (_, row) => (
            <div key={row} className="absolute inset-x-0 flex justify-center" style={{ top: `${((row + 1) / (PLINKO_ROWS + 1)) * 100}%`, gap: `calc(${100 / SLOTS}% - 6px)` }}>
              {Array.from({ length: row + 2 }, (_, peg) => <span key={peg} className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />)}
            </div>
          ))}
          {ball && (
            <span className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-lg transition-all ease-in motion-reduce:transition-none" style={{ left: `${ballLeft}%`, top: `${ballTop}%`, transitionDuration: `${STEP_MS}ms` }} />
          )}
        </div>
        <ol className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${SLOTS}, minmax(0, 1fr))` }} aria-label="Malipo ya Plinko">
          {table.map((value, index) => (
            <li key={index} className={`rounded py-1.5 text-center text-[10px] font-black tabular-nums transition sm:text-xs ${slotTone(value)} ${landedSlot === index ? 'ring-2 ring-foreground motion-safe:scale-110' : ''}`}>
              {value}×
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">Hatari</p>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Kiwango cha hatari">
          {RISKS.map((option) => (
            <button key={option.id} type="button" disabled={busy} aria-pressed={risk === option.id} onClick={() => setRisk(option.id)} className={`min-h-11 rounded-lg border text-sm font-black ${risk === option.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:border-primary'}`}>
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <StakeField id="plinko-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={drop} disabled={busy || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Mpira unashuka…' : `Dondosha mpira · ${formatMoney(game.stake)}`}
      </button>
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
