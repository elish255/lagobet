import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { DALI_PAY_API_BASE_URL, getDaliPayHeaders } from '@/lib/server/dalipay'
import { getSplashPayHeaders, SPLASHPAY_API_BASE_URL } from '@/lib/server/splashpay'
import { isSameOriginJsonRequest } from '@/lib/server/request'

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  const { id } = await context.params
  const { data: withdrawal } = await supabase
    .from('lagobet_withdrawals')
    .select('id, amount_tzs, provider_uuid, provider_reference, status')
    .eq('id', id)
    .maybeSingle()
  if (!withdrawal) return NextResponse.json({ error: 'Ombi halikupatikana.' }, { status: 404 })
  if (['paid', 'failed', 'rejected'].includes(withdrawal.status)) return NextResponse.json({ status: withdrawal.status })
  if (withdrawal.status === 'pending_admin') return NextResponse.json({ status: withdrawal.status, message: 'Ombi linasubiri idhini ya admin kabla ya kutumwa.' }, { status: 202 })
  if (withdrawal.status === 'approved') return NextResponse.json({ status: withdrawal.status, message: 'Ombi limeidhinishwa. Admin atakutumia fedha kisha atasasisha hali kuwa Paid.' }, { status: 202 })
  if (!withdrawal.provider_reference) return NextResponse.json({ status: withdrawal.status, message: 'Ombi linasubiri uthibitisho wa gateway.' }, { status: 202 })

  const isSplashPay = withdrawal.provider_reference.startsWith('INV')
  const headers = isSplashPay ? getSplashPayHeaders() : getDaliPayHeaders()
  if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })
  try {
    const response = await fetch(isSplashPay
      ? `${SPLASHPAY_API_BASE_URL}/disbursements/${encodeURIComponent(withdrawal.provider_reference)}`
      : `${DALI_PAY_API_BASE_URL}/disbursements/${encodeURIComponent(withdrawal.provider_reference)}/status`, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    const result = await response.json().catch(() => null) as {
      success?: boolean
      status?: string
      data?: { uuid?: string; reference?: string; status?: string; amount?: number | string }
    } | null
    const providerStatus = result?.data?.status
    if (!response.ok || !providerStatus || (isSplashPay ? result?.status !== 'success' : !result?.success)) return NextResponse.json({ error: 'Hali haikupatikana. Jaribu tena.' }, { status: 502 })
    if (result?.data?.amount !== undefined && Number(result.data.amount) !== Number(withdrawal.amount_tzs)) return NextResponse.json({ error: 'Kiasi cha payout hakilingani.' }, { status: 409 })

    const normalized = String(providerStatus).toLowerCase()
    const normalizedStatus = ['success', 'successful', 'completed', 'paid'].includes(normalized) ? 'paid' : ['failed', 'cancelled', 'canceled', 'rejected'].includes(normalized) ? 'failed' : 'processing'
    const { error } = await createAdminClient().rpc('lagobet_resolve_withdrawal', {
      p_id: withdrawal.id,
      p_provider_uuid: isSplashPay ? withdrawal.provider_uuid : result?.data?.uuid ?? withdrawal.provider_uuid,
      p_provider_reference: result?.data?.reference ?? withdrawal.provider_reference,
      p_provider_status: normalizedStatus,
    })
    if (error) return NextResponse.json({ error: 'Hali ya payout haikuweza kusawazishwa.' }, { status: 503 })
    return NextResponse.json({ status: normalizedStatus })
  } catch {
    return NextResponse.json({ error: 'Hali ya malipo haipatikani kwa sasa.' }, { status: 502 })
  }
}
