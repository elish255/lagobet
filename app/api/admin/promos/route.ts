import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const codePattern = /^[A-Z0-9_-]{3,32}$/

async function authorized() {
  const context = await getAdminContext()
  if (context.error) return { response: NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 }) }
  if (!context.user || !context.admin) return { response: NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 }) }
  if (!context.isAdmin) return { response: NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 }) }
  return { context }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const access = await authorized()
  if ('response' in access) return access.response
  const { user, admin } = access.context

  let body: { code?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Msimbo si sahihi.' }, { status: 400 })
  }
  const code = String(body.code ?? '').trim().toUpperCase()
  if (!codePattern.test(code)) return NextResponse.json({ error: 'Tumia herufi, namba, dashi au underscore (herufi 3–32).' }, { status: 400 })

  const { error } = await admin.from('lagobet_promo_codes').insert({ code, active: true, created_by: user.id })
  if (error) return NextResponse.json({ error: 'Msimbo tayari upo au haukuundwa.' }, { status: 409 })
  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    action: 'promo_created',
    details: { code },
  })
  if (auditError) return NextResponse.json({ error: 'Msimbo umeundwa lakini kumbukumbu haikuhifadhiwa.' }, { status: 503 })
  return NextResponse.json({ created: true }, { status: 201 })
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const access = await authorized()
  if ('response' in access) return access.response
  const { user, admin } = access.context

  let body: { code?: unknown; active?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  const code = String(body.code ?? '').trim().toUpperCase()
  if (!codePattern.test(code) || typeof body.active !== 'boolean') return NextResponse.json({ error: 'Chagua msimbo na hali yake.' }, { status: 400 })

  const { data, error } = await admin.from('lagobet_promo_codes').update({ active: body.active }).eq('code', code).select('code').maybeSingle()
  if (error || !data) return NextResponse.json({ error: 'Msimbo haukusasishwa.' }, { status: 404 })
  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    action: body.active ? 'promo_activated' : 'promo_deactivated',
    details: { code },
  })
  if (auditError) return NextResponse.json({ error: 'Msimbo umesasishwa lakini kumbukumbu haikuhifadhiwa.' }, { status: 503 })
  return NextResponse.json({ updated: true })
}
