import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { syncFinishedFixtureScores } from '@/lib/server/fixture-scores'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function hasValidCronAuthorization(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false

  const expected = Buffer.from(`Bearer ${secret}`)
  const provided = Buffer.from(request.headers.get('authorization') ?? '')
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

export async function GET(request: NextRequest) {
  if (!hasValidCronAuthorization(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    await syncFinishedFixtureScores()
    return NextResponse.json({ ok: true, completedAt: new Date().toISOString() }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('[cron/football-settlement] Fixture settlement failed:', error)
    return NextResponse.json({ error: 'Fixture settlement failed.' }, { status: 500 })
  }
}
