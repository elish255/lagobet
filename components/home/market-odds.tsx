import { ArrowDown, ArrowUp, Lock } from 'lucide-react'
import type { OddsMarket } from '@/lib/markets'

export type OddsMovement = 'up' | 'down'

export const pillClass = (active: boolean) => `shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? 'border-primary bg-primary/15 text-brand-text' : 'border-border bg-surface text-muted-foreground hover:text-foreground'}`

const marketButtonClass = (selected: boolean) => `flex min-h-12 items-center justify-between gap-3 rounded-[10px] border px-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-primary bg-primary/15' : 'border-border bg-card hover:border-primary/60'}`

export function OddsValue({ odds, movement, selected }: { odds: number; movement?: OddsMovement; selected: boolean }) {
  const Icon = movement === 'up' ? ArrowUp : ArrowDown
  const movementClass = selected ? '' : movement === 'up' ? 'text-up' : 'text-crash'
  return (
    <span className="inline-flex items-center gap-0.5 tabular-nums">
      {movement && <Icon size={10} aria-hidden="true" className={movementClass} />}
      {odds.toFixed(2)}
    </span>
  )
}

type MarketOutcomeButtonProps = {
  market: OddsMarket
  selected: boolean
  locked: boolean
  movement?: OddsMovement
  onToggle: () => void
}

export function MarketOutcomeButton({ market, selected, locked, movement, onToggle }: MarketOutcomeButtonProps) {
  return (
    <button type="button" disabled={locked} aria-label={`${market.market_name}: ${market.outcome}, odds ${market.odds.toFixed(2)}`} aria-pressed={selected} onClick={onToggle} className={marketButtonClass(selected)}>
      <span className={`min-w-0 truncate text-xs font-semibold ${selected ? 'text-brand-text' : 'text-muted-foreground'}`}>{market.outcome}</span>
      <span className={`shrink-0 font-mono text-lg font-bold leading-none ${selected ? 'text-brand-text' : 'text-foreground'}`}>
        {locked ? <Lock size={14} aria-hidden="true" /> : <OddsValue odds={market.odds} movement={movement} selected={selected} />}
      </span>
    </button>
  )
}
