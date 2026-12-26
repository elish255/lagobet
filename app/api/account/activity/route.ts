import { NextResponse } from 'next/server'
import { loadAccountActivity } from '@/lib/server/account-view'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  try {
    const supabase = await createClient({ requestDeadlineMs: 4_000 })
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (!user && (!authError || authError.name === 'AuthSessionMissingError' || authError.status === 401)) {
      return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
    }
    if (authError || !user) return NextResponse.json({ error: 'Historia ya akaunti haipatikani kwa sasa.' }, { status: 503 })

    const admin = createAdminClient({ requestDeadlineMs: 4_000 })
    const activity = await loadAccountActivity(supabase, admin, user.id)
    return NextResponse.json(activity, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch {
    return NextResponse.json(
      { error: 'Historia ya akaunti haipatikani kwa sasa.' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }
}
