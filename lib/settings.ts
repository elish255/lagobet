export type DepositLimits = { min_tzs: number; max_tzs: number }
export type AviatorSounds = { fly_url: string | null; crash_url: string | null; fly_path?: string | null; crash_path?: string | null }
export type BetLimits = { min_tzs: number; max_tzs: number }
export type WithdrawalTier = { name: string; amount_tzs: number }
export type WithdrawalSettings = { min_tzs: number; max_tzs: number; tiers: WithdrawalTier[] }
export type PublicSettings = {
  deposit: DepositLimits
  bets: BetLimits
  withdrawal: WithdrawalSettings
  aviator_sounds: { fly_url: string | null; crash_url: string | null }
}

export const DEFAULT_WITHDRAWAL_SETTINGS: WithdrawalSettings = { min_tzs: 200_000, max_tzs: 5_000_000, tiers: [{ name: 'Kiwango cha 1', amount_tzs: 200_000 }, { name: 'Kiwango cha 2', amount_tzs: 500_000 }, { name: 'Kiwango cha 3', amount_tzs: 1_000_000 }, { name: 'Kiwango cha 4', amount_tzs: 2_000_000 }, { name: 'Kiwango cha 5', amount_tzs: 5_000_000 }] }
export const WITHDRAWAL_LIMIT_CEILING = 50_000_000
export const DEFAULT_DEPOSIT_LIMITS: DepositLimits = { min_tzs: 25_000, max_tzs: 5_000_000 }
export const BET_MAX_STAKE = 5_000_000
export const DEFAULT_BET_LIMITS: BetLimits = { min_tzs: 500, max_tzs: BET_MAX_STAKE }
export const BET_MIN_FLOOR = 100
export const BET_MIN_CEILING = 1_000_000
export const DEPOSIT_LIMIT_FLOOR = 1_000
export const DEPOSIT_LIMIT_CEILING = 50_000_000
export const SOUND_KINDS = ['fly', 'crash'] as const
export type SoundKind = (typeof SOUND_KINDS)[number]

export async function fetchPublicSettings(url: string): Promise<PublicSettings> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('settings unavailable')
  return response.json()
}
