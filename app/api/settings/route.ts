import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAviatorSounds, getDepositLimits } from '@/lib/server/settings'
import type { PublicSettings } from '@/lib/settings'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const admin = createAdminClient()
    const [deposit, sounds] = await Promise.all([getDepositLimits(admin), getAviatorSounds(admin)])
    const body: PublicSettings = { deposit, aviator_sounds: { fly_url: sounds.fly_url, crash_url: sounds.crash_url } }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Mipangilio haipatikani.' }, { status: 503 })
  }
}
