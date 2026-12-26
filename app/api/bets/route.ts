import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { createAdminClient } from '@/lib/supabase/admin'
import { getBetLimits } from '@/lib/server/settings'
import { findUnavailableSelections } from '@/lib/server/bet-availability'
import { DEFAULT_BET_LIMITS } from '@/lib/settings'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kuweka dau.' }, { status: 401 })

  let body: { stake?: unknown; selections?: unknown; idempotencyKey?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za ombi si sahihi.' }, { status: 400 })
  }

  const stake = Number(body.stake)
  const selections = body.selections
  const idempotencyKey = body.idempotencyKey
  if (!Array.isArray(selections) || selections.length < 1 || selections.length > 20 || !uuidPattern.test(String(idempotencyKey))) {
    return NextResponse.json({ error: 'Chaguo za dau si sahihi.' }, { status: 400 })
  }

  const cleanSelections = selections.map((selection) => {
    const row = selection as { event_id?: unknown; market_id?: unknown; outcome?: unknown; selection?: unknown }
    const legacySelection = typeof row.selection === 'string' ? row.selection : null
    return {
      event_id: String(row.event_id ?? ''),
      market_id: Number(row.market_id ?? (legacySelection ? 1 : NaN)),
      outcome: String(row.outcome ?? legacySelection ?? ''),
    }
  })
  if (cleanSelections.some((item) => !uuidPattern.test(item.event_id) || !Number.isInteger(item.market_id) || item.market_id < 1 || item.market_id > 9999 || !item.outcome.trim() || item.outcome.length > 120)) {
    return NextResponse.json({ error: 'Chaguo za mechi si sahihi.' }, { status: 400 })
  }

  const limitsPromise = getBetLimits(createAdminClient()).catch(() => DEFAULT_BET_LIMITS)
  const [limits, { error: setupError }] = await Promise.all([
    limitsPromise,
    supabase.rpc('lagobet_ensure_account'),
  ])
  if (!Number.isSafeInteger(stake) || stake < limits.min_tzs || stake > limits.max_tzs) {
    return NextResponse.json({ error: `Dau lazima liwe kati ya TZS ${limits.min_tzs.toLocaleString('en-US')} na TZS ${limits.max_tzs.toLocaleString('en-US')}.` }, { status: 400 })
  }
  if (setupError) return NextResponse.json({ error: 'Imeshindikana kuandaa akaunti.' }, { status: 500 })

  const { data: betId, error } = await supabase.rpc('lagobet_place_bet', {
    p_selections: cleanSelections,
    p_stake_tzs: stake,
    p_idempotency_key: idempotencyKey,
  })

  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('withdrawal required before betting')) {
      return NextResponse.json({ error: 'FANYA WITHDRAWAL KWANZA NDIPO UWEZE KUWEKA MKEKA', code: 'withdrawal_required' }, { status: 409 })
    }
    if (message.includes('insufficient balance')) return NextResponse.json({ error: 'Salio halitoshi kwa dau hili.' }, { status: 409 })
    const rejectedLegMessage = message.includes('no longer available')
      ? 'Mechi moja au zaidi imeshaanza au haipatikani tena. Iondoe kwenye mkeka kisha ujaribu tena.'
      : message.includes('live odds are unavailable')
        ? 'Odds za live za mechi hii hazipatikani kwa sasa. Iondoe kwenye mkeka.'
        : message.includes('odds are locked')
          ? 'Odds za timu inayoongoza zimefungwa. Chagua soko jingine.'
          : null
    if (rejectedLegMessage) {
      const unavailable = await findUnavailableSelections(createAdminClient(), cleanSelections).catch(() => [])
      const flaggedMessage = unavailable.length === 0
        ? rejectedLegMessage
        : unavailable.length === 1
          ? 'Mechi iliyowekwa alama nyekundu imeshaanza au haipatikani tena. Iondoe kwenye mkeka kisha ujaribu tena.'
          : unavailable.length === cleanSelections.length
            ? 'Mechi zote kwenye mkeka zimeshaanza au hazipatikani tena. Ziondoe kisha uchague mechi nyingine.'
            : 'Mechi zilizowekwa alama nyekundu zimeshaanza au hazipatikani tena. Ziondoe kwenye mkeka kisha ujaribu tena.'
      return NextResponse.json({ error: flaggedMessage, unavailable }, { status: 409 })
    }
    if (message.includes('payout exceeds')) return NextResponse.json({ error: 'Malipo yanayowezekana yamezidi kikomo. Punguza dau au mechi.' }, { status: 400 })
    if (message.includes('stake outside') || message.includes('invalid') || message.includes('duplicate') || message.includes('select between')) {
      return NextResponse.json({ error: 'Dau au chaguo hazikukubaliwa. Hakiki taarifa kisha ujaribu tena.' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Imeshindikana kuweka dau. Jaribu tena.' }, { status: 500 })
  }

  return NextResponse.json({ betId }, { status: 201 })
}
