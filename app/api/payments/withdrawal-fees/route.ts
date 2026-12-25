import { NextRequest, NextResponse } from 'next/server'
import { randomInt } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getSplashPayHeaders, SPLASHPAY_API_BASE_URL } from '@/lib/server/splashpay'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { getWithdrawalStages } from '@/lib/server/settings'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  let body: { phone?: unknown; idempotencyKey?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 }) }
  const phone = String(body.phone ?? '').replace(/\s/g, '')
  const idempotencyKey = String(body.idempotencyKey ?? '')
  if (!/^0[67]\d{8}$/.test(phone) || !uuidPattern.test(idempotencyKey)) return NextResponse.json({ error: 'Weka namba sahihi kabla ya kuendelea.' }, { status: 400 })

  const admin = createAdminClient()
  const stages = await getWithdrawalStages(admin)
  const amount = Number(stages.tax.amount_tzs)
  if (!Number.isSafeInteger(amount) || amount <= 0) return NextResponse.json({ error: 'Ada ya huduma haijawekwa na Admin.' }, { status: 400 })
  const headers = getSplashPayHeaders(idempotencyKey)
  if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })

  const { data: existing, error: lookupError } = await admin.from('lagobet_withdrawal_fee_payments')
    .select('id, status, provider_reference').eq('user_id', user.id).eq('idempotency_key', idempotencyKey).maybeSingle()
  if (lookupError) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })
  if (existing) return NextResponse.json({ feePaymentId: existing.id, status: existing.status, reference: existing.provider_reference }, { status: 200 })

  const reference = `LBF${Date.now()}${randomInt(0, 1_000_000).toString().padStart(6, '0')}`
  const { data: payment, error: insertError } = await admin.from('lagobet_withdrawal_fee_payments').insert({
    user_id: user.id, amount_tzs: amount, phone, provider: 'splashpay', provider_reference: reference,
    idempotency_key: idempotencyKey, status: 'pending',
  }).select('id').single()
  if (insertError || !payment) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })

  try {
    const response = await fetch(`${SPLASHPAY_API_BASE_URL}/payments/mobile-money`, {
      method: 'POST', headers,
      body: JSON.stringify({ amount, currency: 'TZS', reference, phone: `255${phone.slice(1)}`,
        customer_name: String(user.user_metadata.full_name ?? user.email ?? 'LAGOBET User').slice(0, 100),
        customer_email: user.email || `user-${user.id}@lagobet.local` }),
      cache: 'no-store', signal: AbortSignal.timeout(12_000),
    })
    const result = await response.json().catch(() => null) as { status?: string; data?: { reference?: string; status?: string } } | null
    if (!response.ok || result?.status !== 'success') {
      if (response.status >= 400 && response.status < 500) {
        await admin.from('lagobet_withdrawal_fee_payments').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', payment.id).eq('status', 'pending')
        return NextResponse.json({ error: 'Ombi la kulipa ada halikukubaliwa. Jaribu tena.' }, { status: 502 })
      }
      return NextResponse.json({ feePaymentId: payment.id, status: 'processing', reference }, { status: 202 })
    }
    const providerReference = result.data?.reference || reference
    await admin.from('lagobet_withdrawal_fee_payments').update({ provider_reference: providerReference, updated_at: new Date().toISOString() }).eq('id', payment.id)
    return NextResponse.json({ feePaymentId: payment.id, status: result.data?.status || 'processing', reference: providerReference }, { status: 201 })
  } catch {
    return NextResponse.json({ feePaymentId: payment.id, status: 'processing', reference }, { status: 202 })
  }
}
