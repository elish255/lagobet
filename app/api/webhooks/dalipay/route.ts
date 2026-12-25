import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: NextRequest) {
  const callbackSecret = process.env.DALIPAY_CALLBACK_SECRET ?? process.env.DALI_PAY_CALLBACK_SECRET
  if (!callbackSecret) return NextResponse.json({ error: 'Webhook haijasanidiwa.' }, { status: 503 })

  const signature = request.headers.get('x-signature') ?? ''
  const rawBody = await request.text()
  const expected = createHmac('sha256', callbackSecret).update(rawBody).digest()
  if (!/^[a-f0-9]{64}$/i.test(signature)) return NextResponse.json({ error: 'Sahihi si sahihi.' }, { status: 401 })
  const received = Buffer.from(signature, 'hex')
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: 'Sahihi si sahihi.' }, { status: 401 })
  }

  let event: { event?: unknown; data?: { uuid?: unknown; reference?: unknown; external_id?: unknown; status?: unknown; amount?: unknown; currency?: unknown } }
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Payload si sahihi.' }, { status: 400 })
  }

  if (event.event !== 'collection.success' && event.event !== 'collection.failed') {
    return NextResponse.json({ received: true })
  }

  const providerUuid = String(event.data?.uuid ?? '')
  const externalId = String(event.data?.external_id ?? '')
  const amount = Number(event.data?.amount)
  const status = String(event.data?.status ?? '').toLowerCase()
  if (!providerUuid || !Number.isSafeInteger(amount) || amount < 1 || event.data?.currency !== 'TZS') {
    return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 })
  }

  const admin = createAdminClient()
  let depositQuery = admin.from('lagobet_deposits').select('id, amount_tzs, provider_uuid, status')
  if (externalId) depositQuery = depositQuery.eq('external_id', externalId)
  else depositQuery = depositQuery.eq('provider_uuid', providerUuid)
  const { data: deposit, error } = await depositQuery.maybeSingle()
  if (error || !deposit) return NextResponse.json({ error: 'Malipo hayakupatikana.' }, { status: 404 })
  if (deposit.provider_uuid && deposit.provider_uuid !== providerUuid) return NextResponse.json({ error: 'Kitambulisho cha malipo hakilingani.' }, { status: 409 })
  if (Number(deposit.amount_tzs) !== amount) return NextResponse.json({ error: 'Kiasi cha malipo hakilingani.' }, { status: 409 })

  await admin.from('lagobet_deposits').update({
    provider_uuid: providerUuid,
    provider_reference: typeof event.data?.reference === 'string' ? event.data.reference : null,
    updated_at: new Date().toISOString(),
  }).eq('id', deposit.id)

  if (event.event === 'collection.success' && status === 'success') {
    const { error: creditError } = await admin.rpc('lagobet_confirm_deposit', {
      p_provider_uuid: providerUuid,
      p_amount_tzs: amount,
      p_provider_status: status,
      p_provider_reference: typeof event.data?.reference === 'string' ? event.data.reference : null,
    })
    if (creditError) return NextResponse.json({ error: 'Malipo hayakuweza kurekodiwa.' }, { status: 503 })
  } else if (event.event === 'collection.failed' && status === 'failed' && deposit.status === 'pending') {
    await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id).eq('status', 'pending')
  }

  return NextResponse.json({ received: true })
}
