import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { AVIATOR_MAX_AUTO, AVIATOR_MAX_STAKE, AVIATOR_MIN_AUTO, AVIATOR_MIN_STAKE } from '@/lib/aviator'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type Body = {
  action?: unknown
  roundId?: unknown
  slot?: unknown
  stake?: unknown
  autoCashout?: unknown
  idempotencyKey?: unknown
  betId?: unknown
}

function rpcError(message: string) {
  const text = message.toLowerCase()
  if (text.includes('insufficient balance')) return { error: 'Salio halitoshi. Weka pesa kwanza.', status: 409 }
  if (text.includes('betting closed')) return { error: 'Muda wa kuweka dau umeisha kwa raundi hii.', status: 409 }
  if (text.includes('round crashed')) return { error: 'Ndege imeshaondoka. Dau hili limepotea.', status: 409 }
  if (text.includes('round not started')) return { error: 'Raundi bado haijaanza.', status: 409 }
  if (text.includes('slot already used')) return { error: 'Tayari una dau kwenye sehemu hii.', status: 409 }
  if (text.includes('bet not found')) return { error: 'Dau halikupatikana.', status: 404 }
  if (text.includes('stake outside') || text.includes('invalid')) return { error: 'Taarifa za dau si sahihi.', status: 400 }
  return { error: 'Imeshindikana. Jaribu tena.', status: 500 }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kucheza.' }, { status: 401 })

  let body: Body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za ombi si sahihi.' }, { status: 400 })
  }

  if (body.action === 'place') {
    const roundId = Number(body.roundId)
    const slot = Number(body.slot)
    const stake = Number(body.stake)
    const autoCashout = body.autoCashout === null || body.autoCashout === undefined ? null : Number(body.autoCashout)
    if (!Number.isSafeInteger(roundId) || roundId < 1 || (slot !== 1 && slot !== 2) || !uuidPattern.test(String(body.idempotencyKey))) {
      return NextResponse.json({ error: 'Taarifa za dau si sahihi.' }, { status: 400 })
    }
    if (!Number.isSafeInteger(stake) || stake < AVIATOR_MIN_STAKE || stake > AVIATOR_MAX_STAKE) {
      return NextResponse.json({ error: `Dau lazima liwe kati ya TZS ${AVIATOR_MIN_STAKE} na TZS ${AVIATOR_MAX_STAKE.toLocaleString('en-US')}.` }, { status: 400 })
    }
    if (autoCashout !== null && (!Number.isFinite(autoCashout) || autoCashout < AVIATOR_MIN_AUTO || autoCashout > AVIATOR_MAX_AUTO)) {
      return NextResponse.json({ error: `Auto cashout lazima iwe kati ya ${AVIATOR_MIN_AUTO}x na ${AVIATOR_MAX_AUTO}x.` }, { status: 400 })
    }

    const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
    if (setupError) return NextResponse.json({ error: 'Imeshindikana kuandaa akaunti.' }, { status: 500 })

    const { data, error } = await supabase.rpc('lagobet_aviator_place_bet', {
      p_round_id: roundId,
      p_slot: slot,
      p_stake_tzs: stake,
      p_auto_cashout: autoCashout,
      p_idempotency_key: body.idempotencyKey,
    })
    if (error) {
      const mapped = rpcError(error.message)
      return NextResponse.json({ error: mapped.error }, { status: mapped.status })
    }
    return NextResponse.json({ betId: data }, { status: 201 })
  }

  if (body.action === 'cancel' || body.action === 'cashout') {
    if (!uuidPattern.test(String(body.betId))) return NextResponse.json({ error: 'Dau halikupatikana.' }, { status: 400 })
    const fn = body.action === 'cancel' ? 'lagobet_aviator_cancel_bet' : 'lagobet_aviator_cash_out'
    const { data, error } = await supabase.rpc(fn, { p_bet_id: body.betId })
    if (error) {
      const mapped = rpcError(error.message)
      return NextResponse.json({ error: mapped.error }, { status: mapped.status })
    }
    return NextResponse.json(body.action === 'cashout' ? data : { ok: true })
  }

  return NextResponse.json({ error: 'Kitendo hakijulikani.' }, { status: 400 })
}
