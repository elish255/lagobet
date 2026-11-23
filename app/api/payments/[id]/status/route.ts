import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { DALI_PAY_COLLECTIONS_URL, getDaliPayHeaders } from '@/lib/server/dalipay'
import { isSameOriginJsonRequest } from '@/lib/server/request'

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  const { id } = await context.params
  const { data: deposit, error } = await supabase
    .from('lagobet_deposits')
    .select('id, amount_tzs, provider_uuid, provider_reference, status')
    .eq('id', id)
    .maybeSingle()

  if (error || !deposit) return NextResponse.json({ error: 'Malipo hayakupatikana.' }, { status: 404 })
  if (deposit.status === 'paid') return NextResponse.json({ status: 'paid' })
  if (deposit.status === 'failed' || deposit.status === 'cancelled') return NextResponse.json({ status: deposit.status })
  if (!deposit.provider_uuid) return NextResponse.json({ error: 'Malipo bado yanaandaliwa.' }, { status: 409 })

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
