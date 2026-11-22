import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { DALI_PAY_DISBURSEMENTS_URL, DALI_PAY_PROVIDERS, getDaliPayHeaders } from '@/lib/server/dalipay'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  let body: { amount?: unknown; phone?: unknown; provider?: unknown; recipientName?: unknown; idempotencyKey?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za kutoa fedha si sahihi.' }, { status: 400 })
  }

  const amount = Number(body.amount)
  const phone = String(body.phone ?? '').replace(/\s/g, '')
  const provider = String(body.provider ?? '')
  const recipientName = String(body.recipientName ?? '').trim()
  const idempotencyKey = String(body.idempotencyKey ?? '')
  if (!Number.isSafeInteger(amount) || amount < 1000 || amount > 5_000_000 || !/^0[67]\d{8}$/.test(phone) || !DALI_PAY_PROVIDERS.includes(provider as (typeof DALI_PAY_PROVIDERS)[number]) || recipientName.length < 2 || recipientName.length > 100 || !uuidPattern.test(idempotencyKey)) {
    return NextResponse.json({ error: 'Kiasi, jina, namba, mtandao, au kitambulisho cha ombi si sahihi.' }, { status: 400 })
  }

  const headers = getDaliPayHeaders()
  if (!headers) return NextResponse.json({ error: 'DaliPay haijasanidiwa kwa seva hii.' }, { status: 503 })

  const { data: withdrawalId, error: requestError } = await supabase.rpc('lagobet_request_withdrawal', {
    p_amount_tzs: amount,
    p_phone: phone,
    p_provider: provider,
    p_recipient_name: recipientName,
    p_idempotency_key: idempotencyKey,
  })
  if (requestError || !withdrawalId) {
    if (requestError?.message.toLowerCase().includes('insufficient balance')) return NextResponse.json({ error: 'Salio halitoshi kwa ombi hili.' }, { status: 409 })
    if (requestError?.message.toLowerCase().includes('verification required')) return NextResponse.json({ error: 'Uthibitisho wa umri na KYC unahitajika kabla ya kutoa fedha.' }, { status: 403 })
    return NextResponse.json({ error: 'Ombi la kutoa fedha halikukubaliwa.' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: withdrawal, error: lookupError } = await admin
    .from('lagobet_withdrawals')
    .select('id, amount_tzs, phone, provider, recipient_name, external_id, provider_uuid, provider_reference, status')
    .eq('id', withdrawalId)
    .eq('user_id', user.id)
    .single()
  if (lookupError || !withdrawal) return NextResponse.json({ error: 'Ombi limehifadhiwa lakini hali yake haikupatikana.' }, { status: 503 })
  if (withdrawal.status !== 'requesting') {
    return NextResponse.json({ withdrawalId, status: withdrawal.status, reference: withdrawal.provider_reference }, { status: 202 })
  }

  const { data: claimed, error: claimError } = await admin.rpc('lagobet_claim_withdrawal', { p_id: withdrawalId })
  if (claimError || !claimed) {
    return NextResponse.json({ withdrawalId, status: 'processing', message: 'Ombi tayari linafanyiwa kazi. Usitume tena.' }, { status: 202 })
  }

  try {
    const response = await fetch(DALI_PAY_DISBURSEMENTS_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        account_number: phone,
        amount,
        provider,
        external_id: withdrawal.external_id,
        recipient_name: recipientName,
        remarks: `Lagobet withdrawal ${withdrawalId}`,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    })
    const result = await response.json().catch(() => null) as {
      success?: boolean
      data?: { uuid?: string; reference?: string; status?: string; amount?: number }
    } | null

    if (!response.ok || !result?.success) {
      const { error: refundError } = await admin.rpc('lagobet_resolve_withdrawal', {
        p_id: withdrawalId,
        p_provider_uuid: null,
        p_provider_reference: null,
        p_provider_status: 'failed',
      })
      if (refundError) return NextResponse.json({ error: 'DaliPay haikukubali ombi, lakini kurejesha salio kulishindikana. Wasiliana na msaada.' }, { status: 503 })
      return NextResponse.json({ error: 'DaliPay haikukubali ombi. Kiasi kimerejeshwa kwenye pochi.' }, { status: 502 })
    }

    const providerStatus = result.data?.status ?? 'processing'
    const { error: resolveError } = await admin.rpc('lagobet_resolve_withdrawal', {
      p_id: withdrawalId,
      p_provider_uuid: result.data?.uuid ?? null,
      p_provider_reference: result.data?.reference ?? null,
      p_provider_status: providerStatus,
    })
    if (resolveError) return NextResponse.json({ error: 'Ombi limetumwa, lakini hali yake inasubiri kusawazishwa.' }, { status: 503 })
    return NextResponse.json({ withdrawalId, status: providerStatus, reference: result.data?.reference ?? null }, { status: 202 })
  } catch {
    return NextResponse.json({ withdrawalId, status: 'processing', message: 'Hali haijathibitishwa. Usitume ombi jingine; wasiliana na msaada ili kulinganisha malipo.' }, { status: 202 })
  }
}
