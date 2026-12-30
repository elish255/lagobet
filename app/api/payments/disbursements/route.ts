import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { DALI_PAY_PROVIDERS } from '@/lib/server/dalipay'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  let body: { amount?: unknown; phone?: unknown; provider?: unknown; recipientName?: unknown; idempotencyKey?: unknown; feePaymentId?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za kutoa fedha si sahihi.' }, { status: 400 })
  }

  const amount = Number(body.amount)
  const phone = String(body.phone ?? '').replace(/\s/g, '')
  const provider = String(body.provider ?? '')
  const recipientName = String(body.recipientName ?? '').trim().replace(/\s+/g, ' ')
  const idempotencyKey = String(body.idempotencyKey ?? '')
  const feePaymentId = String(body.feePaymentId ?? '')
  if (!uuidPattern.test(feePaymentId)) return NextResponse.json({ error: 'Thibitisha ada ya withdrawal kwanza.' }, { status: 400 })
  if (!Number.isSafeInteger(amount) || amount < 200_000 || amount > 5_000_000 || !/^0[67]\d{8}$/.test(phone) || !DALI_PAY_PROVIDERS.includes(provider as (typeof DALI_PAY_PROVIDERS)[number]) || recipientName.length > 100 || !/^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}'’.-]*)+$/u.test(recipientName) || !uuidPattern.test(idempotencyKey)) {
    return NextResponse.json({ error: 'Kiasi cha chini cha withdrawal ni TZS 200,000; hakiki pia jina, namba na mtandao.' }, { status: 400 })
  }

  const { data: withdrawalId, error: requestError } = await supabase.rpc('lagobet_request_with_paid_fee', {
    p_fee_payment_id: feePaymentId,
    p_amount_tzs: amount,
    p_phone: phone,
    p_provider: provider,
    p_recipient_name: recipientName,
    p_idempotency_key: idempotencyKey,
  })
  if (requestError || !withdrawalId) {
    if (requestError?.message.toLowerCase().includes('insufficient balance')) return NextResponse.json({ error: 'Salio halitoshi kwa ombi hili.' }, { status: 409 })
    return NextResponse.json({ error: 'Ombi la kutoa fedha halikukubaliwa.' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: withdrawal, error: lookupError } = await admin
    .from('lagobet_withdrawals')
    .select('id, status, provider_reference')
    .eq('id', withdrawalId)
    .eq('user_id', user.id)
    .single()
  if (lookupError || !withdrawal) return NextResponse.json({ error: 'Ombi limehifadhiwa lakini hali yake haikupatikana.' }, { status: 503 })

  return NextResponse.json({
    withdrawalId,
    status: withdrawal.status,
    reference: withdrawal.provider_reference,
    message: withdrawal.status === 'pending_admin'
      ? 'Ombi limehifadhiwa na linasubiri idhini ya admin. Kiasi kimetengwa kwenye pochi.'
      : 'Hali ya ombi imesasishwa.',
  }, { status: 202 })
}
