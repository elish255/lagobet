import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { DALI_PAY_DISBURSEMENTS_URL, getDaliPayHeaders } from '@/lib/server/dalipay'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function resolveFailed(admin: ReturnType<typeof import('@/lib/supabase/admin').createAdminClient>, id: string) {
  await admin.rpc('lagobet_resolve_withdrawal', {
    p_id: id,
    p_provider_uuid: null,
    p_provider_reference: null,
    p_provider_status: 'failed',
  })
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  const { id } = await context.params
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Ombi halikupatikana.' }, { status: 404 })
  let body: { action?: unknown; reason?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za malipo si sahihi.' }, { status: 400 })
  }

  if (body.action === 'reject') {
    const reason = String(body.reason ?? '').trim()
    if (reason.length < 5 || reason.length > 250) return NextResponse.json({ error: 'Eleza sababu ya kukataa ombi.' }, { status: 400 })
    const { data, error: rejectError } = await admin.rpc('lagobet_admin_reject_withdrawal', {
      p_id: id,
      p_admin_id: user.id,
      p_reason: reason,
    })
    if (rejectError || data !== true) return NextResponse.json({ error: 'Ombi halikukataliwa. Hakiki kuwa bado linasubiri idhini.' }, { status: 409 })
    return NextResponse.json({ status: 'rejected', refunded: true })
  }

  if (body.action !== 'approve') return NextResponse.json({ error: 'Chagua kuidhinisha au kukataa ombi.' }, { status: 400 })
  const { data: claimed, error: claimError } = await admin.rpc('lagobet_admin_claim_withdrawal', {
    p_id: id,
    p_admin_id: user.id,
  })
  if (claimError || claimed !== true) return NextResponse.json({ error: 'Ombi tayari limeshughulikiwa au halisubiri idhini.' }, { status: 409 })

  const { data: withdrawal, error: lookupError } = await admin
    .from('lagobet_withdrawals')
    .select('id, amount_tzs, phone, provider, recipient_name, external_id')
    .eq('id', id)
    .single()
  if (lookupError || !withdrawal) {
    await resolveFailed(admin, id)
    return NextResponse.json({ error: 'Ombi limeidhinishwa lakini taarifa zake hazikupatikana; salio limerejeshwa.' }, { status: 503 })
  }

  const headers = getDaliPayHeaders()
  if (!headers) {
    await resolveFailed(admin, id)
    return NextResponse.json({ error: 'Huduma ya malipo haipatikani. Kiasi kimerejeshwa kwenye pochi.' }, { status: 503 })
  }

  try {
    const response = await fetch(DALI_PAY_DISBURSEMENTS_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        account_number: withdrawal.phone,
        amount: Number(withdrawal.amount_tzs),
        provider: withdrawal.provider,
        external_id: withdrawal.external_id,
        recipient_name: withdrawal.recipient_name,
        remarks: `Lagobet withdrawal ${withdrawal.id}`,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    })
    const result = await response.json().catch(() => null) as {
      success?: boolean
      data?: { uuid?: string; reference?: string; status?: string; amount?: number }
    } | null

    if (result?.success === false) {
      await resolveFailed(admin, id)
      return NextResponse.json({ error: 'Ombi la malipo halikukubaliwa. Kiasi kimerejeshwa.' }, { status: 502 })
    }
    if (!response.ok || result?.success !== true || !result.data?.uuid) {
      return NextResponse.json({ status: 'processing', message: 'Hali ya malipo haijathibitishwa. Usitume payout nyingine; ombi limeachwa kwa ulinganishi wa admin.' }, { status: 202 })
    }
    if (result.data.amount !== undefined && Number(result.data.amount) !== Number(withdrawal.amount_tzs)) {
      return NextResponse.json({ status: 'processing', message: 'Kiasi cha malipo hakilingani. Ombi limeachwa kwa ulinganishi wa admin.' }, { status: 202 })
    }

    const { error: resolveError } = await admin.rpc('lagobet_resolve_withdrawal', {
      p_id: id,
      p_provider_uuid: result.data.uuid,
      p_provider_reference: result.data.reference ?? null,
      p_provider_status: result.data.status ?? 'processing',
    })
    if (resolveError) return NextResponse.json({ status: 'processing', message: 'Ombi limepokelewa, lakini hali yake inasubiri kusawazishwa.' }, { status: 202 })
    return NextResponse.json({ status: result.data.status ?? 'processing' }, { status: 202 })
  } catch {
    return NextResponse.json({ status: 'processing', message: 'Hali ya payout haijathibitishwa. Usijaribu tena; admin atalinganisha ombi.' }, { status: 202 })
  }
}
