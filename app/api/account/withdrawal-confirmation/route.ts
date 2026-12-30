import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  const { data, error } = await supabase
    .from('lagobet_withdrawals')
    .select('id, amount_tzs, phone, provider, recipient_name, status, provider_reference, created_at')
    .eq('user_id', user.id)
    .eq('status', 'paid')
    .is('paid_acknowledged_at', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) return NextResponse.json({ error: 'Uthibitisho wa withdrawal haupatikani.' }, { status: 503 })
  return NextResponse.json({ confirmation: data })
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  let body: { id?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  const id = String(body.id ?? '')
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Ombi halikupatikana.' }, { status: 404 })

  const { data, error } = await createAdminClient()
    .from('lagobet_withdrawals')
    .update({ paid_acknowledged_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
    .eq('status', 'paid')
    .is('paid_acknowledged_at', null)
    .select('id')
    .maybeSingle()

  if (error) return NextResponse.json({ error: 'Uthibitisho haukuhifadhiwa.' }, { status: 503 })
  if (!data) return NextResponse.json({ error: 'Uthibitisho huu tayari umeshafungwa.' }, { status: 409 })
  return NextResponse.json({ acknowledged: true })
}
