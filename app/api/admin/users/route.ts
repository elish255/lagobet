import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const maxUsersPerRequest = 50

export async function DELETE(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  let body: { userIds?: unknown; reason?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  const userIds = Array.isArray(body.userIds) ? [...new Set(body.userIds.map(String))] : []
  if (userIds.length === 0 || userIds.length > maxUsersPerRequest || !userIds.every((id) => uuidPattern.test(id))) {
    return NextResponse.json({ error: 'Chagua akaunti za kufuta.' }, { status: 400 })
  }
  if (userIds.includes(user.id)) return NextResponse.json({ error: 'Huwezi kufuta akaunti yako mwenyewe.' }, { status: 400 })
  const reason = String(body.reason ?? '').trim()
  if (reason.length < 5 || reason.length > 250) return NextResponse.json({ error: 'Eleza sababu yenye herufi 5 hadi 250.' }, { status: 400 })

  const { data: adminRows, error: adminLookupError } = await admin.from('lagobet_admins').select('user_id').in('user_id', userIds)
  if (adminLookupError) return NextResponse.json({ error: 'Imeshindikana kuhakiki akaunti.' }, { status: 503 })
  if (adminRows.length > 0) return NextResponse.json({ error: 'Akaunti ya admin haiwezi kufutwa hapa.' }, { status: 403 })

  const deletedIds: string[] = []
  const failedIds: string[] = []
  for (const id of userIds) {
    const { error: deleteError } = await admin.auth.admin.deleteUser(id)
    if (deleteError) failedIds.push(id)
    else deletedIds.push(id)
  }

  if (deletedIds.length > 0) {
    const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
      admin_id: user.id,
      action: 'user_deleted',
      target_user_id: null,
      details: { reason, deletedUserIds: deletedIds },
    })
    if (auditError) return NextResponse.json({ error: 'Akaunti zimefutwa lakini kumbukumbu ya admin haikuhifadhiwa.', deleted: deletedIds, failed: failedIds }, { status: 503 })
  }

  if (failedIds.length > 0) {
    return NextResponse.json({
      error: `Akaunti ${failedIds.length} hazikufutwa. Akaunti zenye historia ya marekebisho ya salio ya admin haziwezi kufutwa.`,
      deleted: deletedIds,
      failed: failedIds,
    }, { status: 409 })
  }
  return NextResponse.json({ deleted: deletedIds })
}
