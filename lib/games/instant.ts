export type InstantGame = 'coinflip' | 'wheel' | 'plinko'
export type CoinSide = 'heads' | 'tails'
export type PlinkoRisk = 'low' | 'medium' | 'high'

export const COINFLIP_MULTIPLIER = 1.94
export const WHEEL_SEGMENTS = [0, 1.2, 0, 1.5, 0, 1.2, 0, 2, 0, 1.2, 0, 1.5, 0, 1.2, 0, 5.7, 0, 1.2, 1.5, 1.2] as const
export const PLINKO_ROWS = 12
export const PLINKO_TABLES: Record<PlinkoRisk, readonly number[]> = {
  low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
  medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
  high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
}

export type InstantOutcome =
  | { result: CoinSide }
  | { index: number }
  | { path: number[]; slot: number }

export type InstantResult = {
  game: InstantGame
  outcome: InstantOutcome
  multiplier: number
  payout: number
  win: boolean
  balance: number
}
