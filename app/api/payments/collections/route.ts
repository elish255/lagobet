import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { DALI_PAY_COLLECTIONS_URL, DALI_PAY_PROVIDERS, getDaliPayHeaders } from '@/lib/server/dalipay'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { getDepositLimits } from '@/lib/server/settings'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kuweka fedha.' }, { status: 401 })

  let body: { amount?: unknown; phone?: unknown; provider?: unknown; idempotencyKey?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 })
  }

  const amount = Number(body.amount)
  const phone = String(body.phone ?? '').replace(/\s/g, '')
  const provider = String(body.provider ?? '')
  const idempotencyKey = String(body.idempotencyKey ?? '')
  const admin = createAdminClient()
  const limits = await getDepositLimits(admin)
  if (!Number.isSafeInteger(amount) || amount < limits.min_tzs || amount > limits.max_tzs) {
    const fmt = (value: number) => value.toLocaleString('en-US')
    return NextResponse.json({ error: `Kiasi cha chini cha deposit ni TZS ${fmt(limits.min_tzs)} na kiwango cha juu ni TZS ${fmt(limits.max_tzs)}.` }, { status: 400 })
  }
  if (!/^0[67]\d{8}$/.test(phone) || !DALI_PAY_PROVIDERS.includes(provider as (typeof DALI_PAY_PROVIDERS)[number]) || !uuidPattern.test(idempotencyKey)) {
    return NextResponse.json({ error: 'Namba, mtandao, au kitambulisho cha ombi si sahihi.' }, { status: 400 })
  }

  const headers = getDaliPayHeaders()
  if (!headers) return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa.' }, { status: 503 })

  const { data: existing, error: lookupError } = await admin
    .from('lagobet_deposits')
    .select('id, provider_uuid, status, provider_reference')
    .eq('user_id', user.id)
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle()

  if (lookupError) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })
  if (existing) {
    if (existing.provider_uuid) return NextResponse.json({ depositId: existing.id, status: existing.status, reference: existing.provider_reference })
    return NextResponse.json({ error: 'Ombi hili tayari limepokelewa. Tumia kitambulisho kipya ikiwa unahitaji kujaribu tena.' }, { status: 409 })
  }

  const externalId = `LG${crypto.randomUUID().replace(/-/g, '').slice(0, 26)}`
  const { data: deposit, error: insertError } = await admin
    .from('lagobet_deposits')
    .insert({
      user_id: user.id,
      amount_tzs: amount,
      phone,
      idempotency_key: idempotencyKey,
      external_id: externalId,
      status: 'pending',
    })
    .select('id')
    .single()

  if (insertError || !deposit) return NextResponse.json({ error: 'Imeshindikana kuandaa malipo.' }, { status: 500 })

  try {
    const response = await fetch(DALI_PAY_COLLECTIONS_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        account_number: phone,
        amount,
        currency: 'TZS',
        provider,
        external_id: externalId,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    })
    const result = await response.json().catch(() => null) as {
      success?: boolean
      data?: { uuid?: string; reference?: string; status?: string }
    } | null

    if (!response.ok || !result?.success || !result.data?.uuid) {
      await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id)
      return NextResponse.json({ error: 'Ombi la malipo halikukubaliwa. Hakuna fedha iliyoongezwa kwenye pochi.' }, { status: 502 })
    }

    const { error: updateError } = await admin
      .from('lagobet_deposits')
      .update({ provider_uuid: result.data.uuid, provider_reference: result.data.reference ?? null, updated_at: new Date().toISOString() })
      .eq('id', deposit.id)
    if (updateError) return NextResponse.json({ error: 'Ombi limetumwa lakini hali yake haijahifadhiwa. Sasisha hali ya malipo kabla ya kujaribu tena.' }, { status: 503 })

    return NextResponse.json({ depositId: deposit.id, status: result.data.status ?? 'processing', reference: result.data.reference ?? null }, { status: 201 })
  } catch {
    await admin.from('lagobet_deposits').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', deposit.id)
    return NextResponse.json({ error: 'Huduma ya malipo haipatikani kwa sasa. Hakuna fedha iliyoongezwa kwenye pochi.' }, { status: 502 })
  }
}
