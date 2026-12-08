import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { JACKPOT_PICKS, type JackpotEntrySummary, type JackpotFeed, type JackpotMatch, type PublicJackpot } from '@/lib/jackpot'

export const dynamic = 'force-dynamic'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET() {
  try {
    const supabase = await createClient()
    const admin = createAdminClient()
    const [{ data: { user } }, { data: jackpotRow }] = await Promise.all([
      supabase.auth.getUser(),
      admin
        .from('lagobet_jackpots')
        .select('id, title, stake_tzs, prize_tzs, closes_at, event_ids')
        .eq('status', 'open')
        .gt('closes_at', new Date().toISOString())
        .order('closes_at', { ascending: true })
        .limit(1)
        .maybeSingle(),
    ])

    let jackpot: PublicJackpot | null = null
    if (jackpotRow) {
      const eventIds = jackpotRow.event_ids as string[]
      const [{ data: events }, { count }] = await Promise.all([
        admin.from('lagobet_events').select('id, competition, home_team, away_team, starts_at').in('id', eventIds),
        admin.from('lagobet_jackpot_entries').select('id', { count: 'exact', head: true }).eq('jackpot_id', jackpotRow.id),
      ])
      const byId = new Map((events ?? []).map((event) => [event.id, event as JackpotMatch]))
      jackpot = {
        id: jackpotRow.id,
        title: jackpotRow.title,
        stake_tzs: Number(jackpotRow.stake_tzs),
        prize_tzs: Number(jackpotRow.prize_tzs),
        closes_at: jackpotRow.closes_at,
        entries_count: count ?? 0,
        matches: eventIds.map((id) => byId.get(id)).filter((match): match is JackpotMatch => Boolean(match)),
      }
    }

    let balance: number | null = null
    let entries: JackpotEntrySummary[] = []
    if (user) {
      const [{ data: wallet }, { data: entryRows }] = await Promise.all([
        supabase.from('lagobet_wallets').select('balance_tzs').eq('user_id', user.id).maybeSingle(),
        supabase
          .from('lagobet_jackpot_entries')
          .select('id, jackpot_id, picks, stake_tzs, status, correct_count, payout_tzs, created_at, lagobet_jackpots(title)')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(10),
      ])
      balance = wallet ? Number(wallet.balance_tzs) : null
      entries = (entryRows ?? []).map((row) => {
        const parent = row.lagobet_jackpots as unknown as { title: string } | { title: string }[] | null
        const title = Array.isArray(parent) ? parent[0]?.title : parent?.title
        return {
          id: row.id,
          jackpot_id: row.jackpot_id,
          jackpot_title: title ?? 'Jackpot',
          picks: row.picks as JackpotEntrySummary['picks'],
          stake_tzs: Number(row.stake_tzs),
          status: row.status as JackpotEntrySummary['status'],
          correct_count: row.correct_count,
          payout_tzs: Number(row.payout_tzs),
          created_at: row.created_at,
        }
      })
    }

    const body: JackpotFeed = { jackpot, signedIn: Boolean(user), balance, entries }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Jackpot haipatikani kwa sasa.' }, { status: 503 })
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kucheza jackpot.' }, { status: 401 })

  let body: { jackpotId?: unknown; picks?: unknown; idempotencyKey?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za ombi si sahihi.' }, { status: 400 })
  }

  const { jackpotId, picks, idempotencyKey } = body
  if (!uuidPattern.test(String(jackpotId)) || !uuidPattern.test(String(idempotencyKey)) || !Array.isArray(picks) || picks.length < 3 || picks.length > 20) {
    return NextResponse.json({ error: 'Chaguo za jackpot si sahihi.' }, { status: 400 })
  }
  const cleanPicks = picks.map((item) => {
    const row = item as { event_id?: unknown; pick?: unknown }
    return { event_id: String(row.event_id ?? ''), pick: String(row.pick ?? '') }
  })
  if (cleanPicks.some((item) => !uuidPattern.test(item.event_id) || !JACKPOT_PICKS.includes(item.pick as never))) {
    return NextResponse.json({ error: 'Chagua 1, X au 2 kwa kila mechi.' }, { status: 400 })
  }

  const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
  if (setupError) return NextResponse.json({ error: 'Imeshindikana kuandaa akaunti.' }, { status: 500 })

  const { data: entryId, error } = await supabase.rpc('lagobet_jackpot_enter', {
    p_jackpot_id: jackpotId,
    p_picks: cleanPicks,
    p_idempotency_key: idempotencyKey,
  })
  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('insufficient balance')) return NextResponse.json({ error: 'Salio halitoshi kwa jackpot hii.' }, { status: 409 })
    if (message.includes('closed')) return NextResponse.json({ error: 'Jackpot hii imefungwa. Mechi moja au zaidi imeshaanza.' }, { status: 409 })
    if (message.includes('invalid picks')) return NextResponse.json({ error: 'Chagua 1, X au 2 kwa kila mechi ya jackpot.' }, { status: 400 })
    return NextResponse.json({ error: 'Imeshindikana kuweka jackpot. Jaribu tena.' }, { status: 500 })
  }
  return NextResponse.json({ entryId }, { status: 201 })
}
