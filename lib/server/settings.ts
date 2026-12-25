import type { SupabaseClient } from '@supabase/supabase-js'
import { BET_MAX_STAKE, BET_MIN_CEILING, BET_MIN_FLOOR, DEFAULT_BET_LIMITS, DEFAULT_DEPOSIT_LIMITS, DEFAULT_WITHDRAWAL_SETTINGS, WITHDRAWAL_LIMIT_CEILING, type AviatorSounds, type BetLimits, type DepositLimits, type WithdrawalSettings } from '@/lib/settings'

export async function getBetLimits(admin: SupabaseClient): Promise<BetLimits> {
  const { data } = await admin.from('lagobet_settings').select('value').eq('key', 'bet_limits').maybeSingle()
  const min = Number(data?.value?.min_tzs)
  if (!Number.isSafeInteger(min)) return DEFAULT_BET_LIMITS
  return { min_tzs: Math.min(Math.max(min, BET_MIN_FLOOR), BET_MIN_CEILING), max_tzs: BET_MAX_STAKE }
}

export const SOUNDS_BUCKET = 'lagobet-sounds'

export async function getDepositLimits(admin: SupabaseClient): Promise<DepositLimits> {
  const { data } = await admin.from('lagobet_settings').select('value').eq('key', 'deposit_limits').maybeSingle()
  const min = Number(data?.value?.min_tzs)
  const max = Number(data?.value?.max_tzs)
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 1 || max < min) return DEFAULT_DEPOSIT_LIMITS
  return { min_tzs: min, max_tzs: max }
}


export async function getWithdrawalSettings(admin: SupabaseClient): Promise<WithdrawalSettings> {
  const { data } = await admin.from('lagobet_settings').select('value').eq('key', 'withdrawal_settings').maybeSingle()
  const value = (data?.value ?? {}) as Partial<WithdrawalSettings>
  const min = Number(value.min_tzs)
  const max = Number(value.max_tzs)
  const tiers = Array.isArray(value.tiers) ? value.tiers.filter((tier): tier is { name: string; amount_tzs: number } => Boolean(tier) && typeof tier.name === 'string' && tier.name.trim().length > 0 && Number.isSafeInteger(Number(tier.amount_tzs)) && Number(tier.amount_tzs) > 0).map((tier) => ({ name: tier.name.trim(), amount_tzs: Number(tier.amount_tzs) })) : []
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 1 || max < min || max > WITHDRAWAL_LIMIT_CEILING || tiers.length === 0) return DEFAULT_WITHDRAWAL_SETTINGS
  const validTiers = tiers.filter((tier) => tier.amount_tzs >= min && tier.amount_tzs <= max)
  if (validTiers.length === 0) return DEFAULT_WITHDRAWAL_SETTINGS
  return { min_tzs: min, max_tzs: max, tiers: validTiers }
}

export async function getAviatorSounds(admin: SupabaseClient): Promise<AviatorSounds> {
  const { data } = await admin.from('lagobet_settings').select('value').eq('key', 'aviator_sounds').maybeSingle()
  const value = (data?.value ?? {}) as Partial<AviatorSounds>
  return {
    fly_url: typeof value.fly_url === 'string' ? value.fly_url : null,
    crash_url: typeof value.crash_url === 'string' ? value.crash_url : null,
    fly_path: typeof value.fly_path === 'string' ? value.fly_path : null,
    crash_path: typeof value.crash_path === 'string' ? value.crash_path : null,
  }
}

export async function saveSetting(admin: SupabaseClient, key: string, value: unknown, userId: string) {
  return admin.from('lagobet_settings').upsert({ key, value, updated_by: userId, updated_at: new Date().toISOString() })
}
