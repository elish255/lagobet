import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { MAX_ADMIN_WALLET_ADJUSTMENT_TZS } from '@/lib/wallet'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  let body: { userId?: unknown; amount?: unknown; reason?: unknown; idempotencyKey?: unknown; direction?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za salio si sahihi.' }, { status: 400 })
  }
  const direction = body.direction ?? 'credit'
  if (direction !== 'credit' && direction !== 'debit') return NextResponse.json({ error: 'Chagua kuongeza au kupunguza salio.' }, { status: 400 })

  const userId = String(body.userId ?? '')
  const amount = Number(body.amount)
  const reason = String(body.reason ?? '').trim()
  const idempotencyKey = String(body.idempotencyKey ?? '')
  if (!uuidPattern.test(userId) || !uuidPattern.test(idempotencyKey) || !Number.isSafeInteger(amount) || amount < 1 || amount > MAX_ADMIN_WALLET_ADJUSTMENT_TZS || reason.length < 5 || reason.length > 250) {
    return NextResponse.json({ error: `Weka akaunti, kiasi chanya hadi TZS ${MAX_ADMIN_WALLET_ADJUSTMENT_TZS.toLocaleString('sw-TZ')}, na sababu ya kurekebisha salio.` }, { status: 400 })
  }

  const rpcName = direction === 'debit' ? 'lagobet_admin_debit_wallet' : 'lagobet_admin_adjust_wallet'
  const { data: adjustmentId, error: adjustmentError } = await admin.rpc(rpcName, {
    p_admin_id: user.id,
    p_user_id: userId,
    p_amount_tzs: amount,
    p_reason: reason,
    p_idempotency_key: idempotencyKey,
  })
  if (adjustmentError || typeof adjustmentId !== 'string') {
    if (adjustmentError?.message.includes('Insufficient balance')) return NextResponse.json({ error: 'Salio la mtumiaji haitoshi kwa kiasi hiki.' }, { status: 409 })
    return NextResponse.json({ error: direction === 'debit' ? 'Salio halikupunguzwa.' : 'Salio halikuongezwa.' }, { status: 409 })
  }
  return NextResponse.json({ adjustmentId }, { status: 201 })
}
