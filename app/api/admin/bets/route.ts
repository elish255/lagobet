import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { syncFinishedFixtureScores } from '@/lib/server/fixture-scores'

export const dynamic = 'force-dynamic'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const OPEN_BETS_LIMIT = 100

const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status })

async function requireAdmin(request: NextRequest, { readOnly = false } = {}) {
  if (!readOnly && !isSameOriginJsonRequest(request)) return { response: jsonError('Ombi batili.', 403) }
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return { response: jsonError('Huduma ya admin haipatikani.', 503) }
  if (!user || !admin) return { response: jsonError('Ingia kwanza.', 401) }
  if (!isAdmin) return { response: jsonError('Huna ruhusa ya kufanya hatua hii.', 403) }
  return { user, admin }
}

export async function GET(request: NextRequest) {
  const context = await requireAdmin(request, { readOnly: true })
  if ('response' in context) return context.response
  const { admin } = context

  await syncFinishedFixtureScores().catch(() => undefined)

  const { data: bets, error: betsError } = await admin
    .from('lagobet_bets')
    .select('id, user_id, stake_tzs, total_odds, possible_payout_tzs, created_at, lagobet_bet_selections(id, event_id, market_id, outcome, result, score)')
    .eq('status', 'placed')
    .is('cashed_out_at', null)
    .order('created_at', { ascending: false })
    .limit(OPEN_BETS_LIMIT)
  if (betsError) return jsonError('Imeshindikana kupakia betslip.', 503)

  const betRows = bets ?? []
  const userIds = [...new Set(betRows.map((bet) => bet.user_id))]
  const eventIds = [...new Set(betRows.flatMap((bet) => ((bet.lagobet_bet_selections ?? []) as Array<{ event_id: string }>).map((selection) => selection.event_id)))]

  const [profilesResult, eventsResult] = await Promise.all([
    userIds.length > 0 ? admin.from('lagobet_profiles').select('user_id, username, phone').in('user_id', userIds) : Promise.resolve({ data: [], error: null }),
    eventIds.length > 0 ? admin.from('lagobet_events').select('id, competition, home_team, away_team, starts_at').in('id', eventIds) : Promise.resolve({ data: [], error: null }),
  ])
  if (profilesResult.error || eventsResult.error) return jsonError('Imeshindikana kupakia taarifa za betslip.', 503)

  const profiles = new Map((profilesResult.data ?? []).map((profile) => [profile.user_id, profile]))
  const events = new Map((eventsResult.data ?? []).map((event) => [event.id, event]))

  const result = betRows.map((bet) => {
    const profile = profiles.get(bet.user_id)
    return {
      id: bet.id,
      player: profile?.phone || profile?.username || bet.user_id,
      stake: Number(bet.stake_tzs),
      totalOdds: Number(bet.total_odds),
      payout: Number(bet.possible_payout_tzs),
      createdAt: bet.created_at,
      selections: ((bet.lagobet_bet_selections ?? []) as Array<{ id: string; event_id: string; market_id: number; outcome: string; result: string | null; score: string | null }>).map((selection) => {
        const event = events.get(selection.event_id)
        return {
          id: selection.id,
          result: selection.result ?? 'pending',
          score: selection.score,
          match: event ? `${event.home_team} vs ${event.away_team}` : 'Mechi haijulikani',
          competition: event?.competition ?? '',
          startsAt: event?.starts_at ?? null,
          outcome: selection.outcome,
        }
      }),
    }
  })

  return NextResponse.json({ bets: result }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const context = await requireAdmin(request)
  if ('response' in context) return context.response
  const { user, admin } = context

  let body: { betId?: unknown; result?: unknown; action?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Taarifa za dau si sahihi.', 400)
  }
  const betId = typeof body.betId === 'string' ? body.betId : ''
  const result = body.result
  if (!uuidPattern.test(betId)) return jsonError('Dau halitambuliki.', 400)

  if (body.action === 'cancel') {
    const { data: cancellation, error: cancelError } = await admin.rpc('lagobet_admin_cancel_bet', {
      p_admin_id: user.id,
      p_bet_id: betId,
    })
    if (cancelError) {
      if (cancelError.message.includes('Admin required')) return jsonError('Huna ruhusa ya kufanya hatua hii.', 403)
      if (cancelError.message.includes('Bet not found')) return jsonError('Dau hili halipatikani.', 404)
      if (cancelError.message.includes('Bet not open')) return jsonError('Dau hili tayari limeshasuluhishwa au limetolewa cash out.', 409)
      if (cancelError.message.includes('Wallet not found')) return jsonError('Pochi ya mtumiaji haipatikani.', 409)
      return jsonError('Imeshindikana kufuta dau na kurejesha fedha.', 503)
    }

    const summary = cancellation as { status?: string; refunded_tzs?: number } | null
    return NextResponse.json({ ok: true, status: summary?.status ?? 'void', refunded_tzs: summary?.refunded_tzs ?? 0 })
  }

  if (body.action !== undefined && body.action !== 'settle') return jsonError('Hatua ya dau si sahihi.', 400)
  if (result !== 'won' && result !== 'lost') return jsonError('Matokeo ya dau si sahihi.', 400)

  const { data: settlement, error: settleError } = await admin.rpc('lagobet_admin_settle_bet', { p_bet_id: betId, p_result: result })
  if (settleError) {
    if (settleError.message.includes('Bet not found')) return jsonError('Dau hili halipatikani.', 404)
    if (settleError.message.includes('Bet not open')) return jsonError('Dau hili tayari limeshasuluhishwa au limetolewa cash out.', 409)
    if (settleError.message.includes('Wallet not found')) return jsonError('Pochi ya mtumiaji haipatikani.', 409)
    return jsonError('Imeshindikana kusuluhisha dau.', 503)
  }

  const summary = settlement as { status?: string; paid_tzs?: number } | null
  if (result === 'won') {
    await admin
      .from('lagobet_bet_selections')
      .update({ result: 'won', result_updated_at: new Date().toISOString() })
      .eq('bet_id', betId)
      .eq('result', 'pending')
  }
  await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    reference_id: betId,
    action: 'bet_settled',
    details: { result, paid_tzs: summary?.paid_tzs ?? 0 },
  })

  return NextResponse.json({ ok: true, status: summary?.status ?? result, paid_tzs: summary?.paid_tzs ?? 0 })
}

const selectionResults = new Set(['pending', 'won', 'lost', 'void'])
const scorePattern = /^\d{1,3}-\d{1,3}$/

export async function PATCH(request: NextRequest) {
  const context = await requireAdmin(request)
  if ('response' in context) return context.response
  const { user, admin } = context

  let body: { selectionId?: unknown; result?: unknown; score?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Taarifa za mechi si sahihi.', 400)
  }
  const selectionId = typeof body.selectionId === 'string' ? body.selectionId : ''
  const result = typeof body.result === 'string' ? body.result : ''
  const rawScore = typeof body.score === 'string' ? body.score.replace(/\s+/g, '') : ''
  if (!uuidPattern.test(selectionId)) return jsonError('Mechi haitambuliki.', 400)
  if (!selectionResults.has(result)) return jsonError('Matokeo ya mechi si sahihi.', 400)
  if (rawScore && !scorePattern.test(rawScore)) return jsonError('Matokeo ya goli yaandikwe hivi: 2-1.', 400)

  const { data: updated, error: updateError } = await admin
    .from('lagobet_bet_selections')
    .update({ result, score: rawScore || null, result_updated_at: new Date().toISOString() })
    .eq('id', selectionId)
    .select('id, bet_id')
    .maybeSingle()
  if (updateError) return jsonError('Imeshindikana kuhifadhi matokeo ya mechi.', 503)
  if (!updated) return jsonError('Mechi hii haipatikani.', 404)

  await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    reference_id: updated.bet_id,
    action: 'selection_result_set',
    details: { selection_id: selectionId, result, score: rawScore || null },
  })

  return NextResponse.json({ ok: true })
}
