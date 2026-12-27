import { NextRequest, NextResponse } from 'next/server'
import { randomInt } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getSplashPayHeaders, SPLASHPAY_API_BASE_URL } from '@/lib/server/splashpay'
import { getNoripesaHeaders, NORIPESA_API_BASE_URL } from '@/lib/server/noripesa'
import { createSettloPayment, getSettloPayHeaders } from '@/lib/server/settlopay'
import { getDepositProvider } from '@/lib/server/settings'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { getDepositLimits } from '@/lib/server/settings'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kuweka fedha.' }, { status: 401 })

  let body: { amount?: unknown; phone?: unknown; idempotencyKey?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 })
  }

  const amount = Number(body.amount)
  const phone = String(body.phone ?? '').replace(/\s/g, '')
  const idempotencyKey = String(body.idempotencyKey ?? '')
  const customerName = typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name.trim() : ''
  const emailName = customerName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 64)
  const customerEmail = emailName ? `${emailName}@gmail.com` : ''
  const admin = createAdminClient()
  const limits = await getDepositLimits(admin)
  if (!Number.isSafeInteger(amount) || amount < limits.min_tzs || amount > limits.max_tzs) {
    const fmt = (value: number) => value.toLocaleString('en-US')
    return NextResponse.json({ error: `Kiasi cha chini cha deposit ni TZS ${fmt(limits.min_tzs)} na kiwango cha juu ni TZS ${fmt(limits.max_tzs)}.` }, { status: 400 })
  }
  if (!/^0[67]\d{8}$/.test(phone) || !uuidPattern.test(idempotencyKey)) {
    return NextResponse.json({ error: 'Weka namba sahihi kabla ya kuendelea.' }, { status: 400 })
  }
  if (!customerName || customerName.length > 100 || !customerEmail) return NextResponse.json({ error: 'Jina kamili halipo kwenye akaunti yako. Sasisha taarifa zako kisha ujaribu tena.' }, { status: 400 })

  const provider = await getDepositProvider(admin)
  const headers = provider === 'noripesa'
    ? getNoripesaHeaders(idempotencyKey)
    : provider === 'settlopay'
      ? getSettloPayHeaders(idempotencyKey)
      : getSplashPayHeaders(idempotencyKey)
  if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })

  const { data: existing, error: lookupError } = await admin
    .from('lagobet_deposits')
    .select('id, provider_uuid, status, provider_reference')
    .eq('user_id', user.id)
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle()

  if (lookupError) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })
  if (existing) {
    if (existing.status === 'failed' || existing.status === 'cancelled') return NextResponse.json({ error: 'Ombi la awali halikufanikiwa. Anzisha ombi jipya.' }, { status: 409 })
    return NextResponse.json({ depositId: existing.id, status: existing.status, reference: existing.provider_reference })
  }

  const externalId = provider === 'settlopay'
    ? `ORD-${Date.now()}-${randomInt(0, 1_000_000).toString().padStart(6, '0')}`
    : `INV${Date.now()}${randomInt(0, 1_000_000).toString().padStart(6, '0')}`
  const { data: deposit, error: insertError } = await admin
    .from('lagobet_deposits')
    .insert({
      user_id: user.id,
      amount_tzs: amount,
      phone,
      provider,
      provider_uuid: provider === 'settlopay' ? null : externalId,
      idempotency_key: idempotencyKey,
      external_id: externalId,
      status: 'pending',
    })
    .select('id')
    .single()

  if (insertError || !deposit) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })

  try {
    if (provider === 'settlopay') {
      const { response, payment: settloPayment } = await createSettloPayment({
        amount,
        phone,
        merchantReference: externalId,
        description: `Lagobet deposit ${externalId}`,
        idempotencyKey,
      })
      if (!response.ok || !settloPayment?.id) {
        if (response.status >= 400 && response.status < 500) {
          await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
          return NextResponse.json({ error: 'Malipo hayakukubaliwa. Hakuna fedha iliyoongezwa kwenye pochi.' }, { status: 502 })
        }
        return NextResponse.json({ depositId: deposit.id, status: 'processing', reference: externalId }, { status: 202 })
      }

      const failed = ['BLOCKED', 'FAILED', 'EXPIRED', 'CANCELLED'].includes((settloPayment.state ?? '').toUpperCase())
      const { error: updateError } = await admin.from('lagobet_deposits').update({
        provider_uuid: settloPayment.id,
        provider_reference: settloPayment.ref ?? null,
        status: failed ? 'failed' : 'pending',
        updated_at: new Date().toISOString(),
      }).eq('id', deposit.id)
      if (updateError) return NextResponse.json({ depositId: deposit.id, status: 'processing', reference: externalId }, { status: 202 })
      if (settloPayment.merchant_reference !== externalId || Number(settloPayment.amount?.value) !== amount || settloPayment.amount?.currency !== 'TZS') {
        return NextResponse.json({ depositId: deposit.id, status: 'processing', reference: settloPayment.ref ?? externalId }, { status: 202 })
      }
      return NextResponse.json({ depositId: deposit.id, status: failed ? 'failed' : 'processing', reference: settloPayment.ref ?? externalId }, { status: 201 })
    }

    const response = await fetch(provider === 'noripesa' ? `${NORIPESA_API_BASE_URL}/collect` : `${SPLASHPAY_API_BASE_URL}/payments/mobile-money`, {
      method: 'POST',
      headers,
      body: JSON.stringify(provider === 'noripesa' ? {
        amount,
        phone: `255${phone.slice(1)}`,
        customer_name: customerName,
        customer_email: customerEmail,
        merchant_reference: externalId,
        description: `Lagobet deposit ${externalId}`,
      } : {
        amount,
        currency: 'TZS',
        reference: externalId,
        phone: `255${phone.slice(1)}`,
        customer_name: customerName,
        customer_email: customerEmail,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    })
    const result = await response.json().catch(() => null) as {
      status?: string
      message?: string
      data?: { reference?: string; status?: string; amount?: number | string; currency?: string }
    } | null

    if (!response.ok || result?.status !== 'success') {
      if (response.status >= 400 && response.status < 500) {
        await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id)
        return NextResponse.json({ error: 'Malipo hayakukubaliwa. Hakuna fedha iliyoongezwa kwenye pochi.' }, { status: 502 })
      }
      return NextResponse.json({ error: 'Ombi limetumwa au linachakatwa. Angalia hali kabla ya kujaribu tena.' }, { status: 202 })
    }

    const reference = typeof result.data?.reference === 'string' ? result.data.reference : externalId
    const { error: updateError } = await admin
      .from('lagobet_deposits')
      .update({ provider_reference: reference, updated_at: new Date().toISOString() })
      .eq('id', deposit.id)
    if (updateError) return NextResponse.json({ error: 'Ombi limetumwa lakini hali yake haijahifadhiwa. Angalia hali ya malipo kabla ya kujaribu tena.' }, { status: 202 })

    return NextResponse.json({ depositId: deposit.id, status: result.data?.status ?? 'processing', reference }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Ombi linaweza kuwa limepokelewa. Angalia hali ya malipo kabla ya kujaribu tena.' }, { status: 202 })
  }
}
