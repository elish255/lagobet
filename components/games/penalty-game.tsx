'use client'

import { useState } from 'react'
import { Hand } from 'lucide-react'
import { PENALTY_KEEPER_ZONES, PENALTY_MULTIPLIERS, type InstantResult, type PenaltyRisk } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const ZONE_LABELS = ['Juu kushoto', 'Juu katikati', 'Juu kulia', 'Chini kushoto', 'Chini katikati', 'Chini kulia']
const RISK_LABEL: Record<PenaltyRisk, string> = { low: 'Rahisi', medium: 'Wastani', high: 'Ngumu' }

export function PenaltyGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('penalty', signedIn)
  const [risk, setRisk] = useState<PenaltyRisk>('medium')
  const [zone, setZone] = useState(0)
  const [keeper, setKeeper] = useState<number[]>([])
  const [shooting, setShooting] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Penalty Kick" next="/penalty" />

  async function shoot() {
    setResult(null)
    setKeeper([])
    setShooting(true)
    const outcome = await game.play({ risk, zone })
    if (!outcome || !('keeper' in outcome.outcome)) {
      setShooting(false)
      return
    }
    const covered = outcome.outcome.keeper
    window.setTimeout(() => {
      setKeeper(covered)
      setShooting(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 700)
  }

  const busy = game.pending || shooting

  return (
    <section aria-labelledby="penalty-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="penalty-heading" title="Penalty Kick" balance={game.balance} />

      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="pb-2 text-sm font-semibold">Chagua sehemu ya kupiga</legend>
        <div className="grid grid-cols-3 gap-1.5 rounded-t-xl border-x-8 border-t-8 border-foreground/80 bg-brand-deep p-1.5">
          {ZONE_LABELS.map((label, index) => {
            const saved = keeper.includes(index)
            const picked = zone === index
            return (
              <button
                key={label}
                type="button"
                aria-pressed={picked}
                aria-label={`${label}${saved ? ' (kipa amedaka)' : ''}`}
                onClick={() => setZone(index)}
                className={`flex h-20 items-center justify-center rounded-lg border-2 text-xs font-bold transition ${saved ? 'border-crash bg-crash/30' : picked ? 'border-primary bg-primary/25' : 'border-dashed border-foreground/20 hover:border-primary/60'}`}
              >
                {saved ? <Hand aria-hidden="true" className="size-7 text-crash" /> : picked ? <span className="size-6 rounded-full border-4 border-primary bg-card" aria-hidden="true" /> : null}
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="pb-2 text-sm font-semibold">Ugumu wa kipa</legend>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(RISK_LABEL) as PenaltyRisk[]).map((level) => (
            <button key={level} type="button" aria-pressed={risk === level} onClick={() => setRisk(level)} className={`flex min-h-14 flex-col items-center justify-center rounded-lg border text-sm font-bold ${risk === level ? 'border-primary bg-primary/15 text-foreground' : 'border-border text-muted-foreground'}`}>
              {RISK_LABEL[level]}
              <span className="text-xs font-semibold tabular-nums">{PENALTY_MULTIPLIERS[level]}× · kipa {PENALTY_KEEPER_ZONES[level]}/6</span>
            </button>
          ))}
        </div>
      </fieldset>

      <StakeField id="penalty-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={shoot} disabled={busy || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Inapigwa…' : `Piga penalti · ${formatMoney(game.stake)}`}
      </button>
      {result && 'goal' in result.outcome && <p className="text-center text-2xl font-black">{result.outcome.goal ? 'GOOOAL!' : 'Kipa amedaka!'}</p>}
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
