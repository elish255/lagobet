import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const maxUsersPerRequest = 50
const blockedForever = '87600h'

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

  const blockedIds: string[] = []
  const failedIds: string[] = []
  for (const id of userIds) {
    const { error: banError } = await admin.auth.admin.updateUserById(id, { ban_duration: blockedForever })
    if (banError) failedIds.push(id)
    else blockedIds.push(id)
  }

  if (blockedIds.length > 0) {
    const { error: hideError } = await admin.from('lagobet_deleted_users').upsert(
      blockedIds.map((id) => ({ user_id: id, deleted_by: user.id })),
      { onConflict: 'user_id', ignoreDuplicates: true },
    )
    if (hideError) return NextResponse.json({ error: 'Akaunti zimezuiwa lakini hazikufichwa kwenye orodha. Jaribu tena.', deleted: [], failed: userIds }, { status: 503 })

    const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
      admin_id: user.id,
      action: 'user_deleted',
      target_user_id: null,
      details: { reason, deletedUserIds: blockedIds },
    })
    if (auditError) return NextResponse.json({ error: 'Akaunti zimefichwa lakini kumbukumbu ya admin haikuhifadhiwa.', deleted: blockedIds, failed: failedIds }, { status: 503 })
  }

  if (failedIds.length > 0) {
    return NextResponse.json({
      error: `Akaunti ${failedIds.length} hazikufutwa. Jaribu tena.`,
      deleted: blockedIds,
      failed: failedIds,
    }, { status: 409 })
  }
  return NextResponse.json({ deleted: blockedIds })
}
