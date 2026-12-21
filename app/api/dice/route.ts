import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import {
  DICE_MAX_TARGET,
  DICE_MIN_TARGET,
  GAME_MAX_STAKE,
  GAME_MIN_STAKE,
  isUuid,
  mapGameRpcError,
} from '@/lib/games/config'

type DiceBody = {
  stake?: unknown
  target?: unknown
  direction?: unknown
  idempotencyKey?: unknown
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kucheza.' }, { status: 401 })

  let body: DiceBody
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za ombi si sahihi.' }, { status: 400 })
  }

  const stake = Number(body.stake)
  const target = Number(body.target)
  if (!Number.isSafeInteger(stake) || stake < GAME_MIN_STAKE || stake > GAME_MAX_STAKE) {
    return NextResponse.json({ error: `Dau lazima liwe kati ya TZS ${GAME_MIN_STAKE} na TZS ${GAME_MAX_STAKE.toLocaleString('en-US')}.` }, { status: 400 })
  }
  if (!Number.isFinite(target) || target < DICE_MIN_TARGET || target > DICE_MAX_TARGET) {
    return NextResponse.json({ error: `Lengo lazima liwe kati ya ${DICE_MIN_TARGET} na ${DICE_MAX_TARGET}.` }, { status: 400 })
  }
  if (body.direction !== 'under' && body.direction !== 'over') {
    return NextResponse.json({ error: 'Chagua chini au juu ya lengo.' }, { status: 400 })
  }
  if (!isUuid(body.idempotencyKey)) {
    return NextResponse.json({ error: 'Taarifa za dau si sahihi.' }, { status: 400 })
  }

  const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
  if (setupError) return NextResponse.json({ error: 'Imeshindikana kuandaa akaunti.' }, { status: 500 })

  const { data, error } = await supabase.rpc('lagobet_dice_play', {
    p_stake_tzs: stake,
    p_target: target,
    p_direction: body.direction,
    p_idempotency_key: body.idempotencyKey,
  })
  if (error) {
    const mapped = mapGameRpcError(error.message)
    return NextResponse.json({ error: mapped.error }, { status: mapped.status })
  }
  return NextResponse.json(data)
}
