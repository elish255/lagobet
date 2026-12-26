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
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Ombi halikupatikana.' }, { status: 404 })
  let body: { action?: unknown; reason?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 })
  }

  if (body.action === 'reject') {
    const reason = String(body.reason ?? '').trim()
    if (reason.length < 5 || reason.length > 250) return NextResponse.json({ error: 'Eleza sababu ya kukataa ombi.' }, { status: 400 })
    const { data, error: rejectError } = await admin.rpc('lagobet_admin_reject_withdrawal', {
      p_id: id,
      p_admin_id: user.id,
      p_reason: reason,
    })
    if (rejectError || data !== true) return NextResponse.json({ error: 'Ombi halikukataliwa. Hakiki kuwa bado linasubiri idhini.' }, { status: 409 })
    return NextResponse.json({ status: 'rejected', refunded: true })
  }

  if (body.action === 'approve') {
    const { data: approved, error: approveError } = await admin.rpc('lagobet_admin_claim_withdrawal', {
      p_id: id,
      p_admin_id: user.id,
    })
    if (approveError || approved !== true) return NextResponse.json({ error: 'Ombi tayari limeshughulikiwa au halisubiri idhini.' }, { status: 409 })
    return NextResponse.json({ status: 'approved', message: 'Ombi limeidhinishwa. Tuma fedha kwa mteja, kisha uweke Paid.' })
  }

  if (body.action === 'paid') {
    const { data: paid, error: paidError } = await admin.rpc('lagobet_admin_mark_withdrawal_paid', {
      p_id: id,
      p_admin_id: user.id,
    })
    if (paidError || paid !== true) return NextResponse.json({ error: 'Hali ya ombi si Approved au tayari limeshughulikiwa.' }, { status: 409 })
    return NextResponse.json({ status: 'paid', message: 'Malipo yamethibitishwa kuwa Paid.' })
  }

  return NextResponse.json({ error: 'Chagua Approve, Paid, au kukataa ombi.' }, { status: 400 })
}
