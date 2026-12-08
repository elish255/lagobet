export type JackpotPick = '1' | 'X' | '2'
export const JACKPOT_PICKS: JackpotPick[] = ['1', 'X', '2']
export const DEFAULT_JACKPOT_STAKE = 10_000

export type JackpotMatch = {
  id: string
  competition: string
  home_team: string
  away_team: string
  starts_at: string
}

export type JackpotEntrySummary = {
  id: string
  jackpot_id: string
  jackpot_title: string
  picks: { event_id: string; pick: JackpotPick }[]
  stake_tzs: number
  status: 'pending' | 'won' | 'lost' | 'refunded'
  correct_count: number | null
  payout_tzs: number
  created_at: string
  matches?: JackpotMatch[]
}

export type PublicJackpot = {
  id: string
  title: string
  stake_tzs: number
  prize_tzs: number
  closes_at: string
  entries_count: number
  matches: JackpotMatch[]
}

export type JackpotFeed = {
  jackpot: PublicJackpot | null
  signedIn: boolean
  balance: number | null
  entries: JackpotEntrySummary[]
}

export async function fetchJackpotFeed(url: string): Promise<JackpotFeed> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('jackpot unavailable')
  return response.json()
}
