import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { GAME_MAX_STAKE, GAME_MIN_STAKE, isUuid, mapGameRpcError } from '@/lib/games/config'

const GAMES = ['coinflip', 'wheel', 'plinko', 'slots', 'penalty', 'limbo', 'roulette', 'keno', 'scratch', 'rps'] as const
const RISKS = ['low', 'medium', 'high']
const ROULETTE_TYPES = ['number', 'red', 'black', 'odd', 'even', 'low', 'high', 'dozen']
const HANDS = ['rock', 'paper', 'scissors']

const isIntegerIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

function parseChoice(game: (typeof GAMES)[number], body: Record<string, unknown>): { choice: Record<string, unknown> } | { error: string } {
  switch (game) {
    case 'coinflip':
      return body.side === 'heads' || body.side === 'tails' ? { choice: { side: body.side } } : { error: 'Chagua Heads au Tails.' }
    case 'plinko':
      return RISKS.includes(body.risk as string) ? { choice: { risk: body.risk } } : { error: 'Chagua kiwango cha hatari.' }
    case 'penalty':
      if (!RISKS.includes(body.risk as string)) return { error: 'Chagua kiwango cha hatari.' }
      return isIntegerIn(body.zone, 0, 5) ? { choice: { risk: body.risk, zone: body.zone } } : { error: 'Chagua sehemu ya kupiga.' }
    case 'limbo': {
      const target = typeof body.target === 'number' ? Math.round(body.target * 100) / 100 : NaN
      const valid = target >= 1.01 && target <= 1000 && Math.abs(target - (body.target as number)) < 1e-9
      return valid ? { choice: { target } } : { error: 'Lengo liwe kati ya 1.01× na 1000×.' }
    }
    case 'roulette': {
      const type = body.type as string
      if (!ROULETTE_TYPES.includes(type)) return { error: 'Chagua dau la roulette.' }
      if (type === 'number') return isIntegerIn(body.value, 0, 36) ? { choice: { type, value: body.value } } : { error: 'Chagua namba 0–36.' }
      if (type === 'dozen') return isIntegerIn(body.value, 1, 3) ? { choice: { type, value: body.value } } : { error: 'Chagua dazeni.' }
      return { choice: { type } }
    }
    case 'keno': {
      const picks = body.picks
      const valid = Array.isArray(picks) && picks.length >= 1 && picks.length <= 10 && picks.every((pick) => isIntegerIn(pick, 1, 40)) && new Set(picks).size === picks.length
      return valid ? { choice: { picks } } : { error: 'Chagua namba 1 hadi 10 kati ya 1–40.' }
    }
    case 'rps':
      return HANDS.includes(body.hand as string) ? { choice: { hand: body.hand } } : { error: 'Chagua jiwe, karatasi au mkasi.' }
    default:
      return { choice: {} }
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kucheza.' }, { status: 401 })

  let body: Record<string, unknown>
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

  const parsed = parseChoice(game, body)
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const choice = parsed.choice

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
