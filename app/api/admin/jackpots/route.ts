import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { JACKPOT_PICKS, type JackpotMatch } from '@/lib/jackpot'

export const dynamic = 'force-dynamic'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MIN_LEAD_MS = 15 * 60 * 1000

export type AdminJackpot = {
  id: string
  title: string
  stake_tzs: number
  prize_tzs: number
  closes_at: string
  status: 'open' | 'settled' | 'cancelled'
  winners_count: number | null
  results: Record<string, string> | null
  entries_count: number
  matches: JackpotMatch[]
}
export type AdminJackpotFeed = { jackpots: AdminJackpot[]; candidates: JackpotMatch[] }

async function authorized() {
  const context = await getAdminContext()
  if (context.error) return { response: NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 }) }
  if (!context.user || !context.admin) return { response: NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 }) }
  if (!context.isAdmin) return { response: NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 }) }
  return { context }
}

export async function GET() {
  const access = await authorized()
  if ('response' in access) return access.response
  const { admin } = access.context

  const [{ data: jackpotRows }, { data: candidates }] = await Promise.all([
    admin.from('lagobet_jackpots').select('id, title, stake_tzs, prize_tzs, closes_at, status, winners_count, results, event_ids').order('created_at', { ascending: false }).limit(20),
    admin
      .from('lagobet_events')
      .select('id, competition, home_team, away_team, starts_at')
      .eq('sport', 'football')
      .eq('is_active', true)
      .eq('is_demo', false)
      .eq('status', 'open')
      .gt('starts_at', new Date(Date.now() + MIN_LEAD_MS).toISOString())
      .order('starts_at', { ascending: true })
      .limit(100),
  ])

  const rows = jackpotRows ?? []
  const eventIds = [...new Set(rows.flatMap((row) => row.event_ids as string[]))]
  const [{ data: events }, counts] = await Promise.all([
    eventIds.length ? admin.from('lagobet_events').select('id, competition, home_team, away_team, starts_at').in('id', eventIds) : Promise.resolve({ data: [] as JackpotMatch[] }),
    Promise.all(rows.map((row) => admin.from('lagobet_jackpot_entries').select('id', { count: 'exact', head: true }).eq('jackpot_id', row.id))),
  ])
  const byId = new Map((events ?? []).map((event) => [event.id, event as JackpotMatch]))

  const body: AdminJackpotFeed = {
    candidates: (candidates ?? []) as JackpotMatch[],
    jackpots: rows.map((row, index) => ({
      id: row.id,
      title: row.title,
      stake_tzs: Number(row.stake_tzs),
      prize_tzs: Number(row.prize_tzs),
      closes_at: row.closes_at,
      status: row.status,
      winners_count: row.winners_count,
      results: row.results,
      entries_count: counts[index].count ?? 0,
      matches: (row.event_ids as string[]).map((id) => byId.get(id) ?? { id, competition: '', home_team: 'Mechi', away_team: 'haipatikani', starts_at: row.closes_at }),
    })),
  }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const access = await authorized()
  if ('response' in access) return access.response
  const { admin, user } = access.context

  let body: { title?: unknown; stake?: unknown; prize?: unknown; eventIds?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  const title = String(body.title ?? '').trim()
  const stake = Number(body.stake)
  const prize = Number(body.prize)
  const eventIds = Array.isArray(body.eventIds) ? [...new Set(body.eventIds.map(String))] : []

  if (title.length < 3 || title.length > 80) return NextResponse.json({ error: 'Jina la jackpot liwe herufi 3 hadi 80.' }, { status: 400 })
  if (!Number.isSafeInteger(stake) || stake < 100 || stake > 1_000_000) return NextResponse.json({ error: 'Dau la jackpot liwe kati ya TZS 100 na TZS 1,000,000.' }, { status: 400 })
  if (!Number.isSafeInteger(prize) || prize < 1 || prize > 1_000_000_000) return NextResponse.json({ error: 'Zawadi iwe kati ya TZS 1 na TZS 1,000,000,000.' }, { status: 400 })
  if (eventIds.length < 3 || eventIds.length > 20 || eventIds.some((id) => !uuidPattern.test(id))) return NextResponse.json({ error: 'Chagua mechi 3 hadi 20.' }, { status: 400 })

  const { data: events, error: eventsError } = await admin
    .from('lagobet_events')
    .select('id, starts_at')
    .in('id', eventIds)
    .eq('sport', 'football')
    .eq('is_active', true)
    .eq('is_demo', false)
    .eq('status', 'open')
  if (eventsError) return NextResponse.json({ error: 'Mechi hazikupatikana.' }, { status: 500 })
  const minStart = Date.now() + MIN_LEAD_MS
  if (!events || events.length !== eventIds.length || events.some((event) => new Date(event.starts_at).getTime() <= minStart)) {
    return NextResponse.json({ error: 'Mechi zote lazima ziwe za soka, zipatikane, na zianze baada ya dakika 15 au zaidi.' }, { status: 400 })
  }
  const startsById = new Map(events.map((event) => [event.id, new Date(event.starts_at).getTime()]))
  const ordered = [...eventIds].sort((a, b) => (startsById.get(a) ?? 0) - (startsById.get(b) ?? 0))
  const closesAt = new Date(Math.min(...events.map((event) => new Date(event.starts_at).getTime()))).toISOString()

  const { data: created, error } = await admin
    .from('lagobet_jackpots')
    .insert({ title, stake_tzs: stake, prize_tzs: prize, event_ids: ordered, closes_at: closesAt, created_by: user.id })
    .select('id')
    .single()
  if (error) return NextResponse.json({ error: 'Jackpot haikuundwa.' }, { status: 500 })
  await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'jackpot_created', details: { jackpot_id: created.id, title, stake_tzs: stake, prize_tzs: prize, matches: ordered.length } })
  return NextResponse.json({ id: created.id }, { status: 201 })
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const access = await authorized()
  if ('response' in access) return access.response
  const { admin, user } = access.context

  let body: { id?: unknown; action?: unknown; results?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  const id = String(body.id ?? '')
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Jackpot si sahihi.' }, { status: 400 })

  if (body.action === 'cancel') {
    const { data: refunded, error } = await admin.rpc('lagobet_admin_cancel_jackpot', { p_admin_id: user.id, p_jackpot_id: id })
    if (error) return NextResponse.json({ error: 'Jackpot haikufutwa. Huenda tayari imefungwa.' }, { status: 409 })
    return NextResponse.json({ refunded })
  }

  if (body.action === 'settle') {
    const raw = body.results
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NextResponse.json({ error: 'Weka matokeo ya kila mechi.' }, { status: 400 })
    const results = Object.fromEntries(Object.entries(raw as Record<string, unknown>).map(([key, value]) => [key, String(value)]))
    if (Object.entries(results).some(([key, value]) => !uuidPattern.test(key) || !JACKPOT_PICKS.includes(value as never))) {
      return NextResponse.json({ error: 'Matokeo lazima yawe 1, X au 2.' }, { status: 400 })
    }
    const { data: settlement, error } = await admin.rpc('lagobet_admin_settle_jackpot', { p_admin_id: user.id, p_jackpot_id: id, p_results: results })
    if (error) {
      if (error.message.toLowerCase().includes('invalid results')) return NextResponse.json({ error: 'Weka matokeo (1, X au 2) kwa mechi zote za jackpot.' }, { status: 400 })
      return NextResponse.json({ error: 'Jackpot haikusettle. Huenda tayari imefungwa.' }, { status: 409 })
    }
    return NextResponse.json({ settlement })
  }

  return NextResponse.json({ error: 'Hatua haijulikani.' }, { status: 400 })
}
