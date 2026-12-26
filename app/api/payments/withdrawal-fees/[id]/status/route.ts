import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getSplashPayHeaders, SPLASHPAY_API_BASE_URL } from '@/lib/server/splashpay'
import { getNoripesaHeaders, NORIPESA_API_BASE_URL } from '@/lib/server/noripesa'
import { isSameOriginJsonRequest } from '@/lib/server/request'

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  const { id } = await context.params
  const admin = createAdminClient()
  const { data: payment } = await admin.from('lagobet_withdrawal_fee_payments')
    .select('id, user_id, amount_tzs, provider, provider_reference, status').eq('id', id).eq('user_id', user.id).maybeSingle()
  if (!payment) return NextResponse.json({ error: 'Malipo hayakupatikana.' }, { status: 404 })
  if (payment.status === 'paid' || payment.status === 'failed') return NextResponse.json({ status: payment.status })
  if (!payment.provider_reference) return NextResponse.json({ status: 'processing' }, { status: 202 })
  const provider = payment.provider === 'noripesa' ? 'noripesa' : 'splashpay'
  const headers = provider === 'noripesa' ? getNoripesaHeaders() : getSplashPayHeaders()
  if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani.' }, { status: 503 })
  try {
    const response = await fetch(provider === 'noripesa' ? `${NORIPESA_API_BASE_URL}/status` : `${SPLASHPAY_API_BASE_URL}/payments/check-status`, {
      method: 'POST', headers, body: JSON.stringify({ reference: payment.provider_reference }),
      cache: 'no-store', signal: AbortSignal.timeout(10_000),
    })
    const result = await response.json().catch(() => null) as {
      status?: string
      data?: { reference?: string; merchant_reference?: string; status?: string; amount?: number | string; currency?: string }
    } | null
    const data = result?.data
    if (!response.ok || result?.status !== 'success' || !data?.status) return NextResponse.json({ error: 'Hali ya malipo haikupatikana. Jaribu tena.' }, { status: 502 })
    const returnedReference = provider === 'noripesa' ? data.merchant_reference : data.reference
    if (returnedReference && returnedReference !== payment.provider_reference) return NextResponse.json({ error: 'Rejea ya malipo haikulingana.' }, { status: 409 })
    const status = data.status.toLowerCase()
    if (['success', 'successful', 'completed', 'paid'].includes(status)) {
      if (Number(data.amount) !== Number(payment.amount_tzs) || data.currency !== 'TZS') return NextResponse.json({ error: 'Kiasi au sarafu ya malipo havilingani.' }, { status: 409 })
      const { error } = await admin.from('lagobet_withdrawal_fee_payments').update({ status: 'paid', provider_status: status, updated_at: new Date().toISOString() }).eq('id', payment.id).eq('status', 'pending')
      if (error) return NextResponse.json({ error: 'Malipo yamethibitishwa lakini hali haijahifadhiwa.' }, { status: 503 })
      return NextResponse.json({ status: 'paid' })
    }
    if (['failed', 'cancelled', 'canceled', 'expired'].includes(status)) {
      await admin.from('lagobet_withdrawal_fee_payments').update({ status: 'failed', provider_status: status, updated_at: new Date().toISOString() }).eq('id', payment.id).eq('status', 'pending')
      return NextResponse.json({ status: 'failed' })
    }
    return NextResponse.json({ status: 'processing' })
  } catch { return NextResponse.json({ error: 'Hali ya malipo haipatikani kwa sasa.' }, { status: 502 }) }
}
