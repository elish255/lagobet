import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginRequest } from '@/lib/server/request'
import { syncPlannedMatchSimulation } from '@/lib/server/fixture-scores'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const { user, admin, isAdmin, error } = await getAdminContext()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (error || !admin) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  try {
    const result = await syncPlannedMatchSimulation()
    if (result === 'busy') {
      return NextResponse.json({ error: 'Mechi zinasasishwa tayari. Jaribu tena baada ya muda mfupi.' }, { status: 409 })
    }
  } catch (syncError) {
    console.error('[admin/planned-matches/sync] Processing failed:', syncError)
    return NextResponse.json({ error: 'Imeshindikana kusasisha mechi zilizopangwa.' }, { status: 500 })
  }

  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    action: 'planned_matches_synced',
    details: { triggered_at: new Date().toISOString() },
  })
  if (auditError) {
    console.error('[admin/planned-matches/sync] Audit logging failed:', auditError)
    return NextResponse.json({ error: 'Usasishaji umekamilika lakini kumbukumbu ya admin haikuhifadhiwa.' }, { status: 503 })
  }

  return NextResponse.json({ ok: true })
}
