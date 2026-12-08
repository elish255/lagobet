import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { GAME_MAX_STAKE, GAME_MIN_STAKE, isUuid, mapGameRpcError } from '@/lib/games/config'

const GAMES = ['coinflip', 'wheel', 'plinko'] as const

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kucheza.' }, { status: 401 })

  let body: { game?: unknown; stake?: unknown; side?: unknown; risk?: unknown; idempotencyKey?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za ombi si sahihi.' }, { status: 400 })
  }

  const game = GAMES.find((item) => item === body.game)
  const stake = Number(body.stake)
  if (!game) return NextResponse.json({ error: 'Mchezo haujulikani.' }, { status: 400 })
  if (!Number.isSafeInteger(stake) || stake < GAME_MIN_STAKE || stake > GAME_MAX_STAKE) {
    return NextResponse.json({ error: `Dau lazima liwe kati ya TZS ${GAME_MIN_STAKE} na TZS ${GAME_MAX_STAKE.toLocaleString('en-US')}.` }, { status: 400 })
  }
  if (!isUuid(body.idempotencyKey)) return NextResponse.json({ error: 'Taarifa za dau si sahihi.' }, { status: 400 })

  let choice: Record<string, string> = {}
  if (game === 'coinflip') {
    if (body.side !== 'heads' && body.side !== 'tails') return NextResponse.json({ error: 'Chagua Heads au Tails.' }, { status: 400 })
    choice = { side: body.side }
  } else if (game === 'plinko') {
    if (body.risk !== 'low' && body.risk !== 'medium' && body.risk !== 'high') return NextResponse.json({ error: 'Chagua kiwango cha hatari.' }, { status: 400 })
    choice = { risk: body.risk }
  }

  const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
  if (setupError) return NextResponse.json({ error: 'Imeshindikana kuandaa akaunti.' }, { status: 500 })

  const { data, error } = await supabase.rpc('lagobet_instant_play', {
    p_game: game,
    p_stake_tzs: stake,
    p_choice: choice,
    p_idempotency_key: body.idempotencyKey,
  })
  if (error) {
    const mapped = mapGameRpcError(error.message)
    return NextResponse.json({ error: mapped.error }, { status: mapped.status })
  }
  return NextResponse.json(data)
}
