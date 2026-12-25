import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('lagobet_aviator_state')
  if (error || !data) {
    return NextResponse.json({ error: 'Imeshindikana kupata hali ya mchezo.' }, { status: 503 })
  }
  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}
