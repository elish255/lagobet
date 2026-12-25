'use client'

import { useState } from 'react'
import { Bell, Cherry, Citrus, Grape, Star } from 'lucide-react'
import { SLOT_STRIP, SLOT_SYMBOLS, SLOT_THREE, SLOT_TWO, type InstantResult, type SlotSymbol } from '@/lib/games/instant'
import { formatMoney } from '@/lib/wallet'
import { GameHeader, ResultLine, SignInPrompt, StakeField, useInstantPlay } from '@/components/games/instant-shared'

const SYMBOL_LABEL: Record<SlotSymbol, string> = { cherry: 'Cherry', lemon: 'Limau', orange: 'Chungwa', grape: 'Zabibu', bell: 'Kengele', star: 'Nyota', seven: 'Saba' }

function SymbolIcon({ symbol, className = 'size-10' }: { symbol: SlotSymbol; className?: string }) {
  switch (symbol) {
    case 'cherry': return <Cherry aria-hidden="true" className={`${className} text-crash`} />
    case 'lemon': return <Citrus aria-hidden="true" className={`${className} text-brand-gold`} />
    case 'orange': return <Citrus aria-hidden="true" className={`${className} text-brand-gold opacity-80`} />
    case 'grape': return <Grape aria-hidden="true" className={`${className} text-brand-text`} />
    case 'bell': return <Bell aria-hidden="true" className={`${className} text-brand-gold`} />
    case 'star': return <Star aria-hidden="true" className={`${className} fill-brand-gold text-brand-gold`} />
    default: return <span aria-hidden="true" className="text-4xl font-black italic leading-none text-crash">7</span>
  }
}

const neighbours = (stop: number) => [-1, 0, 1].map((offset) => SLOT_STRIP[(stop + offset + SLOT_STRIP.length) % SLOT_STRIP.length])

export function SlotsGame({ signedIn }: { signedIn: boolean }) {
  const game = useInstantPlay('slots', signedIn)
  const [stops, setStops] = useState([6, 6, 6])
  const [spinning, setSpinning] = useState(false)
  const [result, setResult] = useState<InstantResult | null>(null)

  if (!signedIn) return <SignInPrompt game="Lucky 777" next="/slots" />

  async function spin() {
    setResult(null)
    setSpinning(true)
    const outcome = await game.play()
    if (!outcome || !('stops' in outcome.outcome)) {
      setSpinning(false)
      return
    }
    const finalStops = outcome.outcome.stops
    window.setTimeout(() => {
      setStops(finalStops)
      setSpinning(false)
      setResult(outcome)
      void game.refreshBalance()
    }, 1400)
  }

  const busy = game.pending || spinning

  return (
    <section aria-labelledby="slots-heading" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <GameHeader id="slots-heading" title="Lucky 777" balance={game.balance} />

      <div className="grid grid-cols-3 gap-2 rounded-2xl border-4 border-brand-gold bg-background p-2" aria-live="polite" aria-label={spinning ? 'Reels zinazunguka' : `Matokeo: ${stops.map((stop) => SYMBOL_LABEL[SLOT_STRIP[stop]]).join(', ')}`}>
        {stops.map((stop, reel) => (
          <div key={reel} className="flex flex-col overflow-hidden rounded-xl bg-card">
            {neighbours(stop).map((symbol, row) => (
              <div key={row} className={`flex h-16 items-center justify-center ${row === 1 ? 'border-y-2 border-primary bg-primary/10' : 'opacity-40'} ${spinning ? 'animate-pulse blur-[2px]' : ''}`}>
                <SymbolIcon symbol={spinning ? SLOT_SYMBOLS[(reel + row + stop) % SLOT_SYMBOLS.length] : symbol} />
              </div>
            ))}
          </div>
        ))}
      </div>

      <table className="w-full text-sm">
        <caption className="pb-2 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">Malipo (reel ya 1 na 2, au zote 3)</caption>
        <thead className="text-xs text-muted-foreground">
          <tr><th scope="col" className="text-left font-semibold">Alama</th><th scope="col" className="text-right font-semibold">2 sawa</th><th scope="col" className="text-right font-semibold">3 sawa</th></tr>
        </thead>
        <tbody>
          {[...SLOT_SYMBOLS].reverse().map((symbol) => (
            <tr key={symbol} className="border-t border-border">
              <th scope="row" className="flex items-center gap-2 py-1.5 text-left font-semibold"><SymbolIcon symbol={symbol} className="size-5" /><span className="sr-only">{SYMBOL_LABEL[symbol]}</span></th>
              <td className="text-right tabular-nums">{SLOT_TWO[symbol]}×</td>
              <td className="text-right font-bold tabular-nums">{SLOT_THREE[symbol]}×</td>
            </tr>
          ))}
        </tbody>
      </table>

      <StakeField id="slots-stake" stake={game.stake} setStake={game.setStake} invalid={game.stakeInvalid} disabled={busy} />
      <button type="button" onClick={spin} disabled={busy || game.stakeInvalid} className="min-h-12 rounded-lg bg-primary px-4 font-black text-primary-foreground disabled:opacity-50">
        {busy ? 'Inazunguka…' : `Zungusha · ${formatMoney(game.stake)}`}
      </button>
      <ResultLine result={result} stake={game.stake} />
      {game.message && <p role="alert" className="text-sm text-crash">{game.message}</p>}
    </section>
  )
}
