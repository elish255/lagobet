import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Akaunti haijapatikana.' }, { status: 404 })
  let body: { status?: unknown; ageVerified?: unknown; reason?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za uhakiki si sahihi.' }, { status: 400 })
  }
  const status = String(body.status ?? '')
  const reason = String(body.reason ?? '').trim()
  if (!['pending', 'approved', 'rejected'].includes(status) || typeof body.ageVerified !== 'boolean' || reason.length < 5 || reason.length > 250) {
    return NextResponse.json({ error: 'Chagua hali sahihi na eleza sababu ya uhakiki.' }, { status: 400 })
  }

  const { data, error: reviewError } = await admin.rpc('lagobet_admin_review_user', {
    p_admin_id: user.id,
    p_user_id: id,
    p_kyc_status: status,
    p_age_verified: body.ageVerified,
    p_reason: reason,
  })
  if (reviewError || data !== true) return NextResponse.json({ error: reviewError?.message.includes('Administrators cannot approve') ? 'Admin hawezi kujihakiki mwenyewe.' : 'Uhakiki haukuhifadhiwa.' }, { status: 409 })
  return NextResponse.json({ updated: true })
}
