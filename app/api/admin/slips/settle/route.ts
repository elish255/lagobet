import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return jsonError('Ombi batili.', 403)
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return jsonError('Huduma ya admin haipatikani.', 503)
  if (!user || !admin) return jsonError('Ingia kwanza.', 401)
  if (!isAdmin) return jsonError('Huna ruhusa ya kufanya hatua hii.', 403)

  let body: { phone?: unknown; result?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Taarifa za kusuluhisha si sahihi.', 400)
  }
  const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
  const result = body.result
  if (result !== 'won' && result !== 'lost') return jsonError('Matokeo ya mkeka si sahihi.', 400)
  if (!phone) return jsonError('Weka namba ya simu ya mtumiaji.', 400)

  const { data: slip, error: slipError } = await admin
    .from('lagobet_admin_slips')
    .select('id, selections')
    .eq('is_active', true)
    .maybeSingle()
  if (slipError) return jsonError('Imeshindikana kupata mkeka.', 503)
  if (!slip) return jsonError('Hakuna mkeka uliochapishwa.', 404)

  const { data: settlement, error: settleError } = await admin.rpc('lagobet_admin_settle_slip_bets', {
    p_phone: phone,
    p_selections: slip.selections,
    p_result: result,
  })
  if (settleError) {
    if (settleError.message.includes('User not found')) return jsonError('Mtumiaji mwenye namba hii hajapatikana.', 404)
    if (settleError.message.includes('Invalid phone')) return jsonError('Namba ya simu si sahihi.', 400)
    return jsonError('Imeshindikana kusuluhisha dau.', 503)
  }

  const summary = settlement as { settled_count?: number; paid_tzs?: number } | null
  await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    reference_id: slip.id,
    action: 'slip_bets_settled',
    details: { result, settled_count: summary?.settled_count ?? 0, paid_tzs: summary?.paid_tzs ?? 0 },
  })

  return NextResponse.json({ ok: true, settled_count: summary?.settled_count ?? 0, paid_tzs: summary?.paid_tzs ?? 0 })
}
