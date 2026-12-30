import { NextRequest, NextResponse } from 'next/server'
import { randomInt } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getSplashPayHeaders, SPLASHPAY_API_BASE_URL } from '@/lib/server/splashpay'
import { getNoripesaHeaders, NORIPESA_API_BASE_URL } from '@/lib/server/noripesa'
import { createSettloPayment, getSettloPayHeaders } from '@/lib/server/settlopay'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { getDepositProvider, getWithdrawalStages } from '@/lib/server/settings'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  let body: { phone?: unknown; amount?: unknown; idempotencyKey?: unknown; withdrawalPhone?: unknown; withdrawalProvider?: unknown; recipientName?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 }) }
  const phone = String(body.phone ?? '').replace(/\s/g, '')
  const requestedAmount = Number(body.amount)
  const withdrawalPhone = String(body.withdrawalPhone ?? '').replace(/\s/g, '')
  const withdrawalProvider = String(body.withdrawalProvider ?? '')
  const recipientName = String(body.recipientName ?? '').trim().replace(/\s+/g, ' ')
  const idempotencyKey = String(body.idempotencyKey ?? '')
  const customerName = typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name.trim() : ''
  const emailName = customerName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 64)
  const customerEmail = emailName ? `${emailName}@gmail.com` : ''
  if (!/^0[67]\d{8}$/.test(phone) || !/^0[67]\d{8}$/.test(withdrawalPhone) || !['Tigo', 'Airtel', 'Halopesa', 'Azampesa', 'Mpesa'].includes(withdrawalProvider) || !uuidPattern.test(idempotencyKey)) return NextResponse.json({ error: 'Weka namba na mtandao sahihi kabla ya kuendelea.' }, { status: 400 })
  if (!Number.isSafeInteger(requestedAmount) || requestedAmount < 200_000 || requestedAmount > 5_000_000) return NextResponse.json({ error: 'Kiasi cha withdrawal si sahihi.' }, { status: 400 })
  if (!recipientName || recipientName.length > 100 || !/^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}'’.-]*)+$/u.test(recipientName)) return NextResponse.json({ error: 'Hakiki jina kamili la mpokeaji.' }, { status: 400 })
  if (!customerName || customerName.length > 100 || !customerEmail) return NextResponse.json({ error: 'Jina kamili halipo kwenye akaunti yako. Sasisha taarifa zako kisha ujaribu tena.' }, { status: 400 })

  const admin = createAdminClient()
  // Server-side balance gate: do not initiate the fee PUSH unless the wallet
  // currently covers the requested withdrawal amount. The withdrawal RPC
  // performs the final locked/atomic balance check again before debiting.
  const { data: wallet, error: walletError } = await admin.from('lagobet_wallets')
    .select('balance_tzs').eq('user_id', user.id).maybeSingle()
  if (walletError) return NextResponse.json({ error: 'Imeshindikana kuhakiki salio lako. Jaribu tena.' }, { status: 503 })
  const availableBalance = Number(wallet?.balance_tzs ?? 0)
  if (!Number.isFinite(availableBalance) || availableBalance < requestedAmount) {
    return NextResponse.json({ error: `Salio lako halitoshi kuendelea na withdrawal hii. Salio lililopo ni TZS ${availableBalance.toLocaleString('en-TZ')}; unahitaji angalau TZS ${requestedAmount.toLocaleString('en-TZ')}.` }, { status: 409 })
  }
  const stages = await getWithdrawalStages(admin)
  const amount = Number(stages.tax.amount_tzs)
  if (!Number.isSafeInteger(amount) || amount <= 0) return NextResponse.json({ error: 'Ada ya huduma haijawekwa na Admin.' }, { status: 400 })
  const provider = await getDepositProvider(admin)
  const headers = provider === 'noripesa'
    ? getNoripesaHeaders(idempotencyKey)
    : provider === 'settlopay'
      ? getSettloPayHeaders(idempotencyKey)
      : getSplashPayHeaders(idempotencyKey)
  if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })

  const { data: existing, error: lookupError } = await admin.from('lagobet_withdrawal_fee_payments')
    .select('id, status, provider, provider_reference').eq('user_id', user.id).eq('idempotency_key', idempotencyKey).maybeSingle()
  if (lookupError) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })
  if (existing) return NextResponse.json({ feePaymentId: existing.id, status: existing.status, reference: existing.provider_reference }, { status: 200 })

  const reference = provider === 'settlopay'
    ? `ORD-${Date.now()}-${randomInt(0, 1_000_000).toString().padStart(6, '0')}`
    : `LBF${Date.now()}${randomInt(0, 1_000_000).toString().padStart(6, '0')}`
  const { data: payment, error: insertError } = await admin.from('lagobet_withdrawal_fee_payments').insert({
    user_id: user.id, amount_tzs: amount, phone, provider, provider_reference: reference,
    withdrawal_amount_tzs: requestedAmount, withdrawal_phone: withdrawalPhone,
    withdrawal_provider: withdrawalProvider, recipient_name: recipientName,
    ...(provider === 'settlopay' ? { merchant_reference: reference } : {}),
    idempotency_key: idempotencyKey, status: 'pending',
  }).select('id').single()
  if (insertError || !payment) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })

  try {
    if (provider === 'settlopay') {
      const { response, payment: settloPayment } = await createSettloPayment({
        amount,
        phone,
        merchantReference: reference,
        description: `Lagobet withdrawal fee ${reference}`,
        idempotencyKey,
      })
      if (!response.ok || !settloPayment?.id) {
        if (response.status >= 400 && response.status < 500) {
          await admin.from('lagobet_withdrawal_fee_payments').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', payment.id).eq('status', 'pending')
          return NextResponse.json({ error: 'Ombi la kulipa ada halikukubaliwa. Jaribu tena.' }, { status: 502 })
        }
        return NextResponse.json({ feePaymentId: payment.id, status: 'processing', reference }, { status: 202 })
      }

      const state = (settloPayment.state ?? '').toUpperCase()
      const failed = ['BLOCKED', 'FAILED', 'EXPIRED', 'CANCELLED'].includes(state)
      await admin.from('lagobet_withdrawal_fee_payments').update({
        provider_reference: settloPayment.id,
        merchant_reference: reference,
        provider_status: state || null,
        status: failed ? 'failed' : 'pending',
        updated_at: new Date().toISOString(),
      }).eq('id', payment.id)
      if (settloPayment.merchant_reference !== reference || Number(settloPayment.amount?.value) !== amount || settloPayment.amount?.currency !== 'TZS') {
        return NextResponse.json({ feePaymentId: payment.id, status: 'processing', reference }, { status: 202 })
      }
      return NextResponse.json({ feePaymentId: payment.id, status: failed ? 'failed' : 'processing', reference: settloPayment.ref ?? reference }, { status: 201 })
    }

    const response = await fetch(provider === 'noripesa' ? `${NORIPESA_API_BASE_URL}/collect` : `${SPLASHPAY_API_BASE_URL}/payments/mobile-money`, {
      method: 'POST', headers,
      body: JSON.stringify(provider === 'noripesa' ? {
        amount,
        phone: `255${phone.slice(1)}`,
        customer_name: customerName,
        customer_email: customerEmail,
        merchant_reference: reference,
        description: `Lagobet withdrawal fee ${reference}`,
      } : {
        amount,
        currency: 'TZS',
        reference,
        phone: `255${phone.slice(1)}`,
        customer_name: customerName,
        customer_email: customerEmail,
      }),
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
    const providerReference = provider === 'noripesa' ? reference : result.data?.reference || reference
    await admin.from('lagobet_withdrawal_fee_payments').update({ provider_reference: providerReference, updated_at: new Date().toISOString() }).eq('id', payment.id)
    return NextResponse.json({ feePaymentId: payment.id, status: result.data?.status || 'processing', reference: providerReference }, { status: 201 })
  } catch {
    return NextResponse.json({ feePaymentId: payment.id, status: 'processing', reference }, { status: 202 })
  }
}
