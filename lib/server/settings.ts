import type { SupabaseClient } from '@supabase/supabase-js'
import { BET_MAX_STAKE, BET_MIN_CEILING, BET_MIN_FLOOR, DEFAULT_BET_LIMITS, DEFAULT_DEPOSIT_LIMITS, type AviatorSounds, type BetLimits, type DepositLimits } from '@/lib/settings'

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
