export type DepositLimits = { min_tzs: number; max_tzs: number }
export type AviatorSounds = { fly_url: string | null; crash_url: string | null; fly_path?: string | null; crash_path?: string | null }
export type PublicSettings = {
  deposit: DepositLimits
  aviator_sounds: { fly_url: string | null; crash_url: string | null }
}

export const DEFAULT_DEPOSIT_LIMITS: DepositLimits = { min_tzs: 25_000, max_tzs: 5_000_000 }
export const DEPOSIT_LIMIT_FLOOR = 1_000
export const DEPOSIT_LIMIT_CEILING = 50_000_000
export const SOUND_KINDS = ['fly', 'crash'] as const
export type SoundKind = (typeof SOUND_KINDS)[number]

export async function fetchPublicSettings(url: string): Promise<PublicSettings> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('settings unavailable')
  return response.json()
}
