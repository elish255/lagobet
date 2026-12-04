import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { viewerId?: unknown } | null
  const viewerId = typeof body?.viewerId === 'string' ? body.viewerId : ''
  if (!UUID_PATTERN.test(viewerId)) {
    return NextResponse.json({ error: 'Kitambulisho si sahihi.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('lagobet_aviator_presence_ping', { p_viewer_id: viewerId })
  if (error || typeof data !== 'number') {
    return NextResponse.json({ error: 'Imeshindikana kupata idadi ya wachezaji.' }, { status: 503 })
  }
  return NextResponse.json({ players: data }, { headers: { 'Cache-Control': 'no-store' } })
}
