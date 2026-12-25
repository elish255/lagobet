'use client'

import { useState } from 'react'
import { Hand, HandMetal, Scissors } from 'lucide-react'
import { RPS_WIN_MULTIPLIER, type Hand as HandChoice, type InstantResult } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const HANDS: { value: HandChoice; label: string }[] = [
  { value: 'rock', label: 'Jiwe' },
  { value: 'paper', label: 'Karatasi' },
  { value: 'scissors', label: 'Mkasi' },
]

function HandIcon({ hand, className = 'size-10' }: { hand: HandChoice; className?: string }) {
  if (hand === 'rock') return <HandMetal aria-hidden="true" className={className} />
  if (hand === 'paper') return <Hand aria-hidden="true" className={className} />
  return <Scissors aria-hidden="true" className={className} />
}

export function RpsGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('rps', signedIn)
  const [hand, setHand] = useState<HandChoice>('rock')
  const [dealer, setDealer] = useState<HandChoice | null>(null)
  const [playing, setPlaying] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Rock Paper Scissors" next="/rps" />

  async function play() {
    setResult(null)
    setDealer(null)
    setPlaying(true)
    const outcome = await game.play({ hand })
    if (!outcome || !('dealer' in outcome.outcome)) {
      setPlaying(false)
      return
    }
    const dealerHand = outcome.outcome.dealer
    window.setTimeout(() => {
      setDealer(dealerHand)
      setPlaying(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 800)
  }

  const busy = game.pending || playing
  const verdict = result ? (result.multiplier > 1 ? 'win' : result.multiplier === 1 ? 'tie' : 'lose') : null
  const label = (value: HandChoice) => HANDS.find((item) => item.value === value)?.label

  return (
    <section aria-labelledby="rps-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="rps-heading" title="Rock Paper Scissors" balance={game.balance} />
      <p className="text-sm text-muted-foreground">Shinda dealer upate {RPS_WIN_MULTIPLIER}×. Mkitoka sare unarudishiwa dau lako.</p>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl bg-brand-deep p-5 text-primary-foreground" aria-live="polite">
        <div className="flex flex-col items-center gap-2">
          <span className="text-xs font-semibold opacity-70">Wewe</span>
          <span className="grid size-20 place-items-center rounded-full bg-primary text-primary-foreground"><HandIcon hand={hand} /></span>
          <span className="text-sm font-bold">{label(hand)}</span>
        </div>
        <span className="text-lg font-black opacity-60">VS</span>
        <div className="flex flex-col items-center gap-2">
          <span className="text-xs font-semibold opacity-70">Dealer</span>
          <span className={`grid size-20 place-items-center rounded-full bg-card text-foreground ${playing ? 'animate-bounce' : ''}`}>
            {dealer ? <HandIcon hand={dealer} /> : <span className="text-2xl font-black">?</span>}
          </span>
          <span className="text-sm font-bold">{dealer ? label(dealer) : '—'}</span>
        </div>
      </div>

      <fieldset disabled={busy} className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-semibold">Chagua mkono wako</legend>
        <div className="grid grid-cols-3 gap-2">
          {HANDS.map((item) => (
            <button key={item.value} type="button" aria-pressed={hand === item.value} onClick={() => setHand(item.value)} className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border text-sm font-bold ${hand === item.value ? 'border-primary bg-primary/15' : 'border-border'}`}>
              <HandIcon hand={item.value} className="size-7" />
              {item.label}
            </button>
          ))}
        </div>
      </fieldset>

      <StakeField id="rps-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={play} disabled={busy || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Inachezwa…' : `Cheza · ${formatMoney(game.stake)}`}
      </button>
      {verdict && result && (
        <p role="status" className={`rounded-lg p-3 text-center text-sm font-bold ${verdict === 'win' ? 'bg-primary/15 text-primary' : verdict === 'tie' ? 'bg-muted text-foreground' : 'bg-crash/10 text-crash'}`}>
          {verdict === 'win' ? `Umeshinda ${formatMoney(result.payout)}` : verdict === 'tie' ? `Sare · umerudishiwa ${formatMoney(result.payout)}` : `Umepoteza ${formatMoney(game.stake)}`}
        </p>
      )}
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
