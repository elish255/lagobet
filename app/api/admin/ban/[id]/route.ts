import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  const { id } = await context.params
  if (!uuidPattern.test(id) || id === user.id) return NextResponse.json({ error: 'Akaunti haijapatikana.' }, { status: 404 })
  let body: { banned?: unknown; reason?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  if (typeof body.banned !== 'boolean') return NextResponse.json({ error: 'Chagua hatua ya akaunti.' }, { status: 400 })
  const reason = String(body.reason ?? '').trim()
  if (reason.length < 5 || reason.length > 250) return NextResponse.json({ error: 'Eleza sababu yenye herufi 5 hadi 250.' }, { status: 400 })

  const { data: targetAdmin, error: targetAdminError } = await admin.from('lagobet_admins').select('user_id').eq('user_id', id).maybeSingle()
  if (targetAdminError) return NextResponse.json({ error: 'Imeshindikana kuhakiki akaunti.' }, { status: 503 })
  if (targetAdmin) return NextResponse.json({ error: 'Akaunti ya admin haiwezi kusimamishwa hapa.' }, { status: 403 })

  const { data: update, error: updateError } = await admin.auth.admin.updateUserById(id, {
    ban_duration: body.banned ? '87600h' : 'none',
  })
  if (updateError || !update.user) return NextResponse.json({ error: 'Hali ya akaunti haikubadilishwa.' }, { status: 409 })

  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    action: body.banned ? 'user_suspended' : 'user_reinstated',
    target_user_id: id,
    details: { reason },
  })
  if (auditError) return NextResponse.json({ error: 'Akaunti imesasishwa lakini kumbukumbu ya admin haikuhifadhiwa.' }, { status: 503 })
  return NextResponse.json({ updated: true, bannedUntil: update.user.banned_until })
}
