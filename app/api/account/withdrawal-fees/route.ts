import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  const { data, error } = await createAdminClient()
    .from('lagobet_withdrawal_fee_payments')
    .select('id, amount_tzs, phone, provider, provider_reference, status, created_at, withdrawal_amount_tzs, withdrawal_phone, withdrawal_provider, recipient_name, withdrawal_id')
    .eq('user_id', user.id)
    .is('withdrawal_id', null)
    .neq('status', 'failed')
    .order('created_at', { ascending: false })
    .limit(10)

  if (error) return NextResponse.json({ error: 'Historia ya ada haipatikani.' }, { status: 503 })
  return NextResponse.json({ payments: data ?? [] })
}
