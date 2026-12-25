import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

type SharedSelection = { event_id: string; market_id: number; outcome: string }

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const { data, error } = await createAdminClient({ requestDeadlineMs: 3_000 })
      .from('lagobet_admin_slips')
      .select('id, selections')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      return NextResponse.json({ error: 'Mkeka haupatikani kwa sasa.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }

    return NextResponse.json({
      id: data?.id ?? null,
      selections: (data?.selections ?? null) as SharedSelection[] | null,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Mkeka haupatikani kwa sasa.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
