import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('lagobet_aviator_online_players')
  if (error || typeof data !== 'number') {
    return NextResponse.json({ error: 'Imeshindikana kupata idadi ya wachezaji.' }, { status: 503 })
  }
  return NextResponse.json({ players: data }, { headers: { 'Cache-Control': 'no-store' } })
}
