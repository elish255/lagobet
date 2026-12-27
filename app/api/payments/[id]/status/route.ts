import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { DALI_PAY_COLLECTIONS_URL, getDaliPayHeaders } from '@/lib/server/dalipay'
import { getSplashPayHeaders, SPLASHPAY_API_BASE_URL } from '@/lib/server/splashpay'
import { getNoripesaHeaders, NORIPESA_API_BASE_URL } from '@/lib/server/noripesa'
import { createSettloPayment, getSettloPayHeaders, getSettloPayment } from '@/lib/server/settlopay'
import { isSameOriginJsonRequest } from '@/lib/server/request'

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  const { id } = await context.params
  const { data: deposit, error } = await supabase
    .from('lagobet_deposits')
    .select('id, user_id, amount_tzs, phone, provider, provider_uuid, provider_reference, external_id, idempotency_key, status')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (error || !deposit) return NextResponse.json({ error: 'Malipo hayakupatikana.' }, { status: 404 })
  if (deposit.status === 'paid') return NextResponse.json({ status: 'paid' })
  if (deposit.status === 'failed' || deposit.status === 'cancelled') return NextResponse.json({ status: deposit.status })

  if (deposit.provider === 'settlopay') {
    if (!getSettloPayHeaders()) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })
    const admin = createAdminClient()
    try {
      let paymentId = deposit.provider_uuid
      if (!paymentId) {
        if (!deposit.external_id?.startsWith('ORD-') || !deposit.idempotency_key) {
          return NextResponse.json({ error: 'Malipo bado yanaandaliwa.' }, { status: 409 })
        }
        const retry = await createSettloPayment({
          amount: Number(deposit.amount_tzs),
          phone: deposit.phone,
          merchantReference: deposit.external_id,
          description: `Lagobet deposit ${deposit.external_id}`,
          idempotencyKey: deposit.idempotency_key,
        })
        if (!retry.response.ok || !retry.payment?.id) {
          if (retry.response.status >= 400 && retry.response.status < 500) {
            await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
            return NextResponse.json({ status: 'failed' })
          }
          return NextResponse.json({ status: 'processing' })
        }
        paymentId = retry.payment.id
        await admin.from('lagobet_deposits').update({ provider_uuid: paymentId, provider_reference: retry.payment.ref ?? null, updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
      }

      const { response, payment } = await getSettloPayment(paymentId)
      if (!response.ok || !payment?.id || !payment.state) return NextResponse.json({ error: 'Hali ya malipo haikupatikana. Jaribu tena.' }, { status: 502 })
      if (payment.id !== paymentId || payment.merchant_reference !== deposit.external_id || Number(payment.amount?.value) !== Number(deposit.amount_tzs) || payment.amount?.currency !== 'TZS') {
        return NextResponse.json({ error: 'Taarifa za malipo hazilingani. Wasiliana na msaada.' }, { status: 409 })
      }

      const state = payment.state.toUpperCase()
      if (state === 'SUCCEEDED') {
        const { data: credited, error: creditError } = await admin.rpc('lagobet_confirm_deposit', {
          p_provider_uuid: paymentId,
          p_amount_tzs: Number(payment.amount?.value),
          p_provider_status: 'success',
          p_provider_reference: payment.ref ?? deposit.provider_reference,
        })
        if (creditError) return NextResponse.json({ error: 'Malipo yamethibitishwa lakini pochi haijasasishwa.' }, { status: 503 })
        if (credited !== true) {
          const { data: latestDeposit } = await admin.from('lagobet_deposits').select('status').eq('id', deposit.id).maybeSingle()
          if (latestDeposit?.status !== 'paid') return NextResponse.json({ error: 'Malipo hayakuweza kuthibitishwa. Wasiliana na msaada.' }, { status: 409 })
        }
        return NextResponse.json({ status: 'paid' })
      }
      if (['BLOCKED', 'FAILED', 'EXPIRED', 'CANCELLED'].includes(state)) {
        await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
        return NextResponse.json({ status: 'failed' })
      }
      return NextResponse.json({ status: 'processing' })
    } catch {
      return NextResponse.json({ error: 'Hali ya malipo haipatikani kwa sasa. Jaribu tena.' }, { status: 502 })
    }
  }

  if (!deposit.provider_uuid) return NextResponse.json({ error: 'Malipo bado yanaandaliwa.' }, { status: 409 })

  if (deposit.provider === 'noripesa') {
    const headers = getNoripesaHeaders()
    if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })

    try {
      const response = await fetch(`${NORIPESA_API_BASE_URL}/status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reference: deposit.provider_uuid }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      })
      const result = await response.json().catch(() => null) as {
        status?: string
        data?: { reference?: string; merchant_reference?: string; status?: string; amount?: number | string; currency?: string }
      } | null
      const payment = result?.data
      if (!response.ok || result?.status !== 'success' || !payment?.status) {
        return NextResponse.json({ error: 'Hali ya malipo haikupatikana. Jaribu tena.' }, { status: 502 })
      }
      if (payment.merchant_reference && payment.merchant_reference !== deposit.provider_uuid) {
        return NextResponse.json({ error: 'Rejea ya malipo haikulingana.' }, { status: 409 })
      }

      const providerStatus = payment.status.toLowerCase()
      const admin = createAdminClient()
      if (['success', 'successful', 'completed', 'paid'].includes(providerStatus)) {
        if (Number(payment.amount) !== Number(deposit.amount_tzs) || payment.currency !== 'TZS') {
          return NextResponse.json({ error: 'Taarifa za malipo hazilingani. Wasiliana na msaada.' }, { status: 409 })
        }
        const { data: credited, error: creditError } = await admin.rpc('lagobet_confirm_deposit', {
          p_provider_uuid: deposit.provider_uuid,
          p_amount_tzs: Number(payment.amount),
          p_provider_status: providerStatus,
          p_provider_reference: payment.reference ?? deposit.provider_reference,
        })
        if (creditError) return NextResponse.json({ error: 'Malipo yamethibitishwa lakini pochi haijasasishwa.' }, { status: 503 })
        if (credited !== true) {
          const { data: latestDeposit } = await admin.from('lagobet_deposits').select('status').eq('id', deposit.id).maybeSingle()
          if (latestDeposit?.status !== 'paid') return NextResponse.json({ error: 'Malipo hayakuweza kuthibitishwa. Wasiliana na msaada.' }, { status: 409 })
        }
        return NextResponse.json({ status: 'paid' })
      }

      if (['failed', 'cancelled', 'canceled', 'expired'].includes(providerStatus)) {
        await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
        return NextResponse.json({ status: 'failed' })
      }
      return NextResponse.json({ status: 'processing' })
    } catch {
      return NextResponse.json({ error: 'Hali ya malipo haipatikani kwa sasa. Jaribu tena.' }, { status: 502 })
    }
  }

  if (deposit.provider === 'splashpay') {
    const headers = getSplashPayHeaders()
    if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })

    try {
      const response = await fetch(`${SPLASHPAY_API_BASE_URL}/payments/check-status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reference: deposit.provider_uuid }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      })
      const result = await response.json().catch(() => null) as {
        status?: string
        data?: { reference?: string; status?: string; amount?: number | string; currency?: string }
      } | null
      const payment = result?.data
      if (!response.ok || !payment?.status) return NextResponse.json({ error: 'Hali ya malipo haikupatikana. Jaribu tena.' }, { status: 502 })
      if (payment.reference && payment.reference !== deposit.provider_uuid) return NextResponse.json({ error: 'Rejea ya malipo haikulingana.' }, { status: 409 })

      const providerStatus = payment.status.toLowerCase()
      const admin = createAdminClient()
      if (['success', 'successful', 'completed', 'paid'].includes(providerStatus)) {
        if (Number(payment.amount) !== Number(deposit.amount_tzs) || payment.currency !== 'TZS') {
          return NextResponse.json({ error: 'Taarifa za malipo hazilingani. Wasiliana na msaada.' }, { status: 409 })
        }
        const { data: credited, error: creditError } = await admin.rpc('lagobet_confirm_deposit', {
          p_provider_uuid: deposit.provider_uuid,
          p_amount_tzs: Number(payment.amount),
          p_provider_status: providerStatus,
          p_provider_reference: payment.reference ?? deposit.provider_reference,
        })
        if (creditError) return NextResponse.json({ error: 'Malipo yamethibitishwa lakini pochi haijasasishwa.' }, { status: 503 })
        if (credited !== true) {
          const { data: latestDeposit } = await admin.from('lagobet_deposits').select('status').eq('id', deposit.id).maybeSingle()
          if (latestDeposit?.status !== 'paid') return NextResponse.json({ error: 'Malipo hayakuweza kuthibitishwa. Wasiliana na msaada.' }, { status: 409 })
        }
        return NextResponse.json({ status: 'paid' })
      }

      if (['failed', 'cancelled', 'canceled'].includes(providerStatus)) {
        await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
        return NextResponse.json({ status: 'failed' })
      }
      return NextResponse.json({ status: 'processing' })
    } catch {
      return NextResponse.json({ error: 'Hali ya malipo haipatikani kwa sasa. Jaribu tena.' }, { status: 502 })
    }
  }

  const headers = getDaliPayHeaders()
  if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })

  try {
    const response = await fetch(`${DALI_PAY_COLLECTIONS_URL}/${encodeURIComponent(deposit.provider_uuid)}/status`, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    const result = await response.json().catch(() => null) as {
      success?: boolean
      data?: { uuid?: string; reference?: string; status?: string; amount?: number; currency?: string }
    } | null

    if (!response.ok || !result?.success || !result.data?.status) {
      return NextResponse.json({ error: 'Hali ya malipo haikupatikana. Jaribu tena.' }, { status: 502 })
    }

    const providerStatus = result.data.status.toLowerCase()
    const admin = createAdminClient()
    if (providerStatus === 'success') {
      if (Number(result.data.amount) !== Number(deposit.amount_tzs) || (result.data.currency && result.data.currency !== 'TZS')) {
        return NextResponse.json({ error: 'Taarifa za malipo hazilingani. Wasiliana na msaada.' }, { status: 409 })
      }
      const { error: creditError } = await admin.rpc('lagobet_confirm_deposit', {
        p_provider_uuid: deposit.provider_uuid,
        p_amount_tzs: Number(result.data.amount),
        p_provider_status: providerStatus,
        p_provider_reference: result.data.reference ?? deposit.provider_reference,
      })
      if (creditError) return NextResponse.json({ error: 'Malipo yamethibitishwa lakini pochi haijasasishwa.' }, { status: 503 })
      return NextResponse.json({ status: 'paid' })
    }

    if (providerStatus === 'failed') {
      await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
      return NextResponse.json({ status: 'failed' })
    }

    return NextResponse.json({ status: 'processing' })
  } catch {
    return NextResponse.json({ error: 'Hali ya malipo haipatikani kwa sasa. Jaribu tena.' }, { status: 502 })
  }
}
