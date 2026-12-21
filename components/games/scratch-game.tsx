'use client'

import { useState } from 'react'
import { SCRATCH_PRIZES, type InstantResult } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

function shuffle<T>(items: T[]) {
  const random = new Uint32Array(items.length)
  crypto.getRandomValues(random)
  for (let index = items.length - 1; index > 0; index--) {
    const swap = random[index] % (index + 1)
    ;[items[index], items[swap]] = [items[swap], items[index]]
  }
  return items
}

// The server decides the prize; the card only lays out symbols so that exactly that prize (or none) appears three times.
function buildCard(prize: number) {
  const cells: number[] = []
  if (prize > 0) cells.push(prize, prize, prize)
  const fillers = shuffle(SCRATCH_PRIZES.filter((value) => value !== prize).flatMap((value) => [value, value]))
  for (const value of fillers) {
    if (cells.length >= 9) break
    if (cells.filter((item) => item === value).length < 2) cells.push(value)
  }
  return shuffle(cells)
}

export function ScratchGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('scratch', signedIn)
  const [card, setCard] = useState<number[] | null>(null)
  const [revealed, setRevealed] = useState<boolean[]>(Array(9).fill(false))
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Scratch & Win" next="/scratch" />

  const finished = revealed.every(Boolean)

  async function buy() {
    setResult(null)
    const outcome = await game.play()
    if (!outcome || !('prize' in outcome.outcome)) return
    setCard(buildCard(Number(outcome.outcome.prize)))
    setRevealed(Array(9).fill(false))
    setResult(outcome)
  }

  function reveal(index: number) {
    setRevealed((current) => {
      const next = current.map((value, position) => value || position === index)
      if (next.every(Boolean)) void game.refreshBalance()
      return next
    })
  }

  function revealAll() {
    setRevealed(Array(9).fill(true))
    void game.refreshBalance()
  }

  const winning = result && finished ? Number((result.outcome as { prize: number }).prize) : 0
  const active = card !== null && !finished

  return (
    <section aria-labelledby="scratch-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="scratch-heading" title="Scratch & Win" balance={game.balance} />
      <p className="text-sm text-muted-foreground">Pata alama 3 zinazofanana ushinde hadi 100× ya dau.</p>

      <div className="grid grid-cols-3 gap-2 rounded-2xl border-4 border-brand-gold bg-brand-deep p-3">
        {Array.from({ length: 9 }, (_, index) => {
          const value = card?.[index]
          const isOpen = revealed[index] && value !== undefined
          const highlight = finished && winning > 0 && value === winning
          return (
            <button
              key={index}
              type="button"
              disabled={!active || revealed[index]}
              onClick={() => reveal(index)}
              aria-label={isOpen ? `${value}×` : 'Kwangua kisanduku'}
              className={`flex aspect-square items-center justify-center rounded-xl text-xl font-black tabular-nums transition ${isOpen ? (highlight ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground') : 'bg-muted-foreground/60 text-transparent hover:bg-muted-foreground/80'}`}
            >
              {isOpen ? `${value}×` : '?'}
            </button>
          )
        })}
      </div>

      {active && <button type="button" onClick={revealAll} className="min-h-11 rounded-lg border border-border font-bold hover:border-primary">Fungua zote</button>}

      <StakeField id="scratch-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={game.pending || active} />
      <button type="button" onClick={buy} disabled={game.pending || active || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {game.pending ? 'Inanunua…' : active ? 'Kwangua kadi kwanza' : `Nunua kadi · ${formatMoney(game.stake)}`}
      </button>
      {finished && <ResultLine result={result} stake={game.stake} />}
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
