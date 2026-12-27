import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

export async function PATCH(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  let body: { optOut?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  if (typeof body.optOut !== 'boolean') return NextResponse.json({ error: 'Chaguo la SMS si sahihi.' }, { status: 400 })

  const optOut = body.optOut
  const changedAt = new Date().toISOString()
  const { data, error } = await createAdminClient()
    .from('lagobet_profiles')
    .update({
      sms_opt_out: optOut,
      sms_opt_out_at: optOut ? changedAt : null,
      sms_marketing_consent_at: optOut ? null : changedAt,
    })
    .eq('user_id', user.id)
    .select('sms_opt_out')
    .maybeSingle()
  if (error || !data) return NextResponse.json({ error: 'Chaguo la SMS halikuhifadhiwa. Jaribu tena.' }, { status: 503 })
  return NextResponse.json({ optOut: data.sms_opt_out })
}
