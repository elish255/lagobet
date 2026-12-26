import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAviatorSounds, getBetLimits, getDepositLimits, getDepositProvider, getWithdrawalStages } from '@/lib/server/settings'
import type { PublicSettings } from '@/lib/settings'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const admin = createAdminClient()
    const [deposit, deposit_provider, bets, sounds, withdrawal_stages] = await Promise.all([getDepositLimits(admin), getDepositProvider(admin), getBetLimits(admin), getAviatorSounds(admin), getWithdrawalStages(admin)])
    const body: PublicSettings = { deposit, deposit_provider, bets, withdrawal_stages, aviator_sounds: { fly_url: sounds.fly_url, crash_url: sounds.crash_url } }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Mipangilio haipatikani.' }, { status: 503 })
  }
}
