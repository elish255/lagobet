const GROWTH_PER_MS = 0.00006

export const AVIATOR_MIN_STAKE = 100
export const AVIATOR_MAX_STAKE = 500_000
export const AVIATOR_MIN_AUTO = 1.01
export const AVIATOR_MAX_AUTO = 1000

export function multiplierAt(elapsedMs: number) {
  return Math.floor(Math.exp(GROWTH_PER_MS * Math.max(0, elapsedMs)) * 100) / 100
}

export function elapsedForMultiplier(multiplier: number) {
  return Math.log(Math.max(multiplier, 1)) / GROWTH_PER_MS
}

export type AviatorPhase = 'betting' | 'flying' | 'crashed'

export type AviatorRound = {
  id: number
  phase: AviatorPhase
  seed_hash: string
  starts_at: number
  crash_point: number | null
  server_seed: string | null
}

export type AviatorMyBet = {
  id: string
  slot: 1 | 2
  stake: number
  auto_cashout: number | null
  status: 'active' | 'won' | 'lost'
  multiplier: number | null
  payout: number | null
}

export type AviatorPublicBet = {
  player: string
  stake: number
  multiplier: number | null
  payout: number | null
  status: 'active' | 'won' | 'lost'
}

export type AviatorHistoryBet = {
  id: string
  created_at: string
  stake: number
  multiplier: number | null
  payout: number | null
  status: 'won' | 'lost'
  crash_point: number
}

export type AviatorState = {
  server_time: number
  round: AviatorRound
  history: { id: number; crash_point: number }[]
  bets_count: number
  bets: AviatorPublicBet[]
  balance?: number | null
  my_bets?: AviatorMyBet[]
  my_history?: AviatorHistoryBet[]
}

export const formatTzs = (value: number) => Math.floor(value).toLocaleString('en-US')

export function multiplierTone(value: number) {
  if (value >= 10) return 'text-crash'
  if (value >= 2) return 'text-primary'
  return 'text-muted-foreground'
}
