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

  let body: { action?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 })
  }
  if (body.action !== 'paid') return NextResponse.json({ error: 'Hatua inayotakiwa ni Paid.' }, { status: 400 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Muamala haukupatikana.' }, { status: 404 })
  const { data: paid, error: paidError } = await admin.rpc('lagobet_admin_mark_withdrawal_fee_paid', {
    p_id: id,
    p_admin_id: user.id,
  })
  if (paidError || paid !== true) return NextResponse.json({ error: 'Muamala haupo tena kwenye hali ya kusubiri.' }, { status: 409 })
  return NextResponse.json({ status: 'paid', message: 'Ada imethibitishwa kuwa Paid. User anaweza kuendelea na ombi la withdrawal.' })
}
