import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status })
const score = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 99

export async function GET() {
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error || !admin) return fail('Huduma ya admin haipatikani.', 503)
  if (!user) return fail('Ingia kwanza.', 401)
  if (!isAdmin) return fail('Huna ruhusa.', 403)
  const { data, count, error: dbError } = await admin.from('lagobet_admin_simulated_matches')
    .select('*', { count: 'exact' }).order('starts_at', { ascending: true }).limit(100)
  if (dbError) return fail('Mechi hazikupatikana. Hakikisha migration ime-run.', 503)
  return NextResponse.json({ matches: data ?? [], count: count ?? data?.length ?? 0 })
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return fail('Ombi batili.', 403)
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error || !admin) return fail('Huduma ya admin haipatikani.', 503)
  if (!user) return fail('Ingia kwanza.', 401)
  if (!isAdmin) return fail('Huna ruhusa.', 403)
  let body: Record<string, unknown>
  try { body = await request.json() } catch { return fail('Taarifa si sahihi.', 400) }
  const home = typeof body.homeTeam === 'string' ? body.homeTeam.trim() : ''
  const away = typeof body.awayTeam === 'string' ? body.awayTeam.trim() : ''
  const starts = typeof body.startsAt === 'string' ? new Date(body.startsAt) : new Date('')
  const competition = typeof body.competition === 'string' && body.competition.trim() ? body.competition.trim() : 'Mechi za majaribio'
  const fh = body.firstHalf as { home?: unknown; away?: unknown } | undefined
  const ft = body.fullTime as { home?: unknown; away?: unknown } | undefined
  const goalTeam = body.goalTeam === 'home' || body.goalTeam === 'away' ? body.goalTeam : null
  const goalMinute = body.goalMinute === '' || body.goalMinute == null ? null : Number(body.goalMinute)
  if (!home || !away || home.length > 100 || away.length > 100 || home.toLowerCase() === away.toLowerCase() || !Number.isFinite(starts.getTime()) || starts.getTime() <= Date.now()
    || !fh || !ft || !score(fh.home) || !score(fh.away) || !score(ft.home) || !score(ft.away)
    || (goalTeam && (!Number.isInteger(goalMinute) || Number(goalMinute) < 1 || Number(goalMinute) > 45))) {
    return fail('Hakiki timu, tarehe, saa, score na dakika ya goli.', 400)
  }
  const { data, error: dbError } = await admin.from('lagobet_admin_simulated_matches').insert({
    home_team: home, away_team: away, competition, starts_at: starts.toISOString(),
    first_half_home: fh.home, first_half_away: fh.away, goal_team: goalTeam,
    goal_minute: goalMinute, full_time_home: ft.home, full_time_away: ft.away,
    created_by: user.id,
  }).select('*').single()
  if (dbError) return fail('Mechi haikuhifadhiwa. Hakikisha migration ime-run.', 503)
  await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, reference_id: data.id, action: 'simulated_match_created', details: { home_team: home, away_team: away, starts_at: starts.toISOString() } })
  return NextResponse.json({ ok: true, match: data })
}
