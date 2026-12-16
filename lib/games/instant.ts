export type InstantGame = 'coinflip' | 'wheel' | 'plinko' | 'slots' | 'penalty' | 'limbo' | 'roulette' | 'keno' | 'scratch' | 'rps'
export type CoinSide = 'heads' | 'tails'
export type PlinkoRisk = 'low' | 'medium' | 'high'
export type PenaltyRisk = PlinkoRisk
export type RouletteBetType = 'number' | 'red' | 'black' | 'odd' | 'even' | 'low' | 'high' | 'dozen'
export type Hand = 'rock' | 'paper' | 'scissors'
export type SlotSymbol = 'cherry' | 'lemon' | 'orange' | 'grape' | 'bell' | 'star' | 'seven'

export const COINFLIP_MULTIPLIER = 1.94
export const WHEEL_SEGMENTS = [0, 1.2, 0, 1.5, 0, 1.2, 0, 2, 0, 1.2, 0, 1.5, 0, 1.2, 0, 5.7, 0, 1.2, 1.5, 1.2] as const
export const PLINKO_ROWS = 12
export const PLINKO_TABLES: Record<PlinkoRisk, readonly number[]> = {
  low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
  medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
  high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
}

export const SLOT_SYMBOLS: SlotSymbol[] = ['cherry', 'lemon', 'orange', 'grape', 'bell', 'star', 'seven']
export const SLOT_STRIP: SlotSymbol[] = ['cherry', 'lemon', 'orange', 'grape', 'bell', 'star', 'seven', 'cherry', 'lemon', 'orange', 'grape', 'bell', 'star', 'cherry', 'lemon', 'orange', 'grape', 'bell', 'cherry', 'lemon', 'orange', 'grape', 'cherry', 'lemon', 'orange', 'grape', 'cherry', 'lemon', 'orange', 'cherry', 'lemon', 'cherry']
export const SLOT_THREE: Record<SlotSymbol, number> = { cherry: 7.7, lemon: 12.32, orange: 18.48, grape: 30.8, bell: 77.01, star: 154.03, seven: 770.17 }
export const SLOT_TWO: Record<SlotSymbol, number> = { cherry: 1.54, lemon: 1.54, orange: 2.31, grape: 3.08, bell: 6.16, star: 9.24, seven: 15.4 }

export const PENALTY_KEEPER_ZONES: Record<PenaltyRisk, number> = { low: 1, medium: 2, high: 3 }
export const PENALTY_MULTIPLIERS: Record<PenaltyRisk, number> = { low: 1.16, medium: 1.45, high: 1.94 }

export const LIMBO_MIN_TARGET = 1.01
export const LIMBO_MAX_TARGET = 1000

export const ROULETTE_WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
export const ROULETTE_REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]
export const rouletteColor = (value: number) => (value === 0 ? 'green' : ROULETTE_REDS.includes(value) ? 'red' : 'black')

export const KENO_NUMBERS = 40
export const KENO_DRAWN = 10
export const KENO_MAX_PICKS = 10
export const KENO_PAYTABLE: number[][] = [[], [0, 3.88], [0, 1.32, 7.96], [0, 0, 4.45, 29.71], [0, 0, 2.32, 9.28, 46.44], [0, 0, 1.17, 4.7, 23.52, 117.6], [0, 0, 0, 4.1, 13.69, 54.76, 273.81], [0, 0, 0, 2.5, 7.51, 25.05, 100.2, 501.04], [0, 0, 0, 1.31, 5.26, 15.79, 52.65, 210.63, 1053.18], [0, 0, 0, 1.11, 3.34, 8.91, 22.29, 89.18, 334.43, 1560.68], [0, 0, 0, 0, 2.8, 8.42, 22.47, 70.22, 280.88, 1123.54, 4213.3]]

export const SCRATCH_PRIZES = [100, 20, 10, 5, 2, 1] as const
export const RPS_WIN_MULTIPLIER = 1.91

export type InstantOutcome =
  | { result: CoinSide }
  | { index: number }
  | { path: number[]; slot: number }
  | { stops: number[]; symbols: SlotSymbol[] }
  | { keeper: number[]; goal: boolean }
  | { result: number }
  | { number: number }
  | { drawn: number[]; hits: number }
  | { prize: number }
  | { dealer: Hand }

export type InstantResult = {
  game: InstantGame
  outcome: InstantOutcome
  multiplier: number
  payout: number
  win: boolean
  balance: number
}
