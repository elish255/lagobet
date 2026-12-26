import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { syncPlannedMatchSimulation } from '@/lib/server/fixture-scores'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authorization = request.headers.get('authorization')
  if (!secret || !authorization) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const expected = Buffer.from(`Bearer ${secret}`)
  const supplied = Buffer.from(authorization)
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await syncPlannedMatchSimulation()
    return NextResponse.json({ ok: true, skipped: result === 'busy' })
  } catch {
    // Fixed message only: do not expose database errors or credentials.
    console.error('[cron/planned-matches] Sync failed')
    return NextResponse.json({ error: 'Match sync unavailable' }, { status: 503 })
  }
}
