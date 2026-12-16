'use client'

import Image from 'next/image'
import { useState } from 'react'
import { COINFLIP_MULTIPLIER, type CoinSide, type InstantResult } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const LABEL: Record<CoinSide, string> = { heads: 'Heads', tails: 'Tails' }

export function CoinFlipGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('coinflip', signedIn)
  const [side, setSide] = useState<CoinSide>('heads')
  const [shown, setShown] = useState<CoinSide>('heads')
  const [spins, setSpins] = useState(0)
  const [flipping, setFlipping] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Coin Flip" next="/coinflip" />

  async function flip() {
    setResult(null)
    setFlipping(true)
    const outcome = await game.play({ side })
    if (!outcome || !('result' in outcome.outcome) || typeof outcome.outcome.result !== 'string') {
      setFlipping(false)
      return
    }
    const landed = outcome.outcome.result
    setSpins((value) => value + 4 + ((value % 2 === 0 ? 'heads' : 'tails') === landed ? 0 : 1))
    setShown(landed)
    window.setTimeout(() => {
      setFlipping(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 1100)
  }

  const busy = game.pending || flipping

  return (
    <section aria-labelledby="coinflip-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="coinflip-heading" title="Coin Flip" balance={game.balance} />

      <div className="flex justify-center py-6 [perspective:800px]">
        <div
          role="img"
          aria-live="polite"
          aria-label={flipping ? 'Sarafu inarushwa' : `Sarafu: ${LABEL[shown]}`}
          className="relative size-40 transition-transform duration-1000 ease-out [transform-style:preserve-3d] motion-reduce:duration-0"
          style={{ transform: `rotateY(${spins * 180}deg)` }}
        >
          <div className="absolute inset-0 [backface-visibility:hidden]">
            <Image src="/images/coinflip-heads.webp" alt="" aria-hidden="true" width={320} height={320} className="size-full object-contain" style={{ clipPath: 'circle(47%)' }} />
          </div>
          <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
            <Image src="/images/coinflip-tails.webp" alt="" aria-hidden="true" width={320} height={320} className="size-full object-contain" style={{ clipPath: 'circle(47%)' }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Chagua upande">
        {(['heads', 'tails'] as const).map((option) => (
          <button key={option} type="button" disabled={busy} aria-pressed={side === option} onClick={() => setSide(option)} className={`min-h-12 rounded-lg border text-sm font-black ${side === option ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:border-primary'}`}>
            {LABEL[option]}
          </button>
        ))}
      </div>

      <StakeField id="coinflip-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <p className="text-sm text-muted-foreground">Ukishinda: <strong className="tabular-nums text-foreground">{formatMoney(Math.floor(game.stake * COINFLIP_MULTIPLIER))}</strong> ({COINFLIP_MULTIPLIER}×, nafasi 50%)</p>

      <button type="button" onClick={flip} disabled={busy || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Inarusha…' : `Rusha sarafu · ${formatMoney(game.stake)}`}
      </button>
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
