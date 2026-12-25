import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import {
  GAME_MAX_STAKE,
  GAME_MIN_STAKE,
  MINES_GRID_SIZE,
  MINES_MAX_COUNT,
  MINES_MIN_COUNT,
  isUuid,
  mapGameRpcError,
} from '@/lib/games/config'

type MinesBody = {
  action?: unknown
  stake?: unknown
  mines?: unknown
  gameId?: unknown
  tile?: unknown
  idempotencyKey?: unknown
}

async function currentUserId() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ game: null })

  const { data, error } = await supabase.rpc('lagobet_mines_active')
  if (error) return NextResponse.json({ error: 'Imeshindikana kupata mchezo.' }, { status: 500 })
  return NextResponse.json({ game: data })
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  if (!(await currentUserId())) return NextResponse.json({ error: 'Ingia kwanza ili kucheza.' }, { status: 401 })

  let body: MinesBody
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za ombi si sahihi.' }, { status: 400 })
  }

  const supabase = await createClient()

  if (body.action === 'start') {
    const stake = Number(body.stake)
    const mines = Number(body.mines)
    if (!Number.isSafeInteger(stake) || stake < GAME_MIN_STAKE || stake > GAME_MAX_STAKE) {
      return NextResponse.json({ error: `Dau lazima liwe kati ya TZS ${GAME_MIN_STAKE} na TZS ${GAME_MAX_STAKE.toLocaleString('en-US')}.` }, { status: 400 })
    }
    if (!Number.isSafeInteger(mines) || mines < MINES_MIN_COUNT || mines > MINES_MAX_COUNT) {
      return NextResponse.json({ error: `Idadi ya mabomu lazima iwe kati ya ${MINES_MIN_COUNT} na ${MINES_MAX_COUNT}.` }, { status: 400 })
    }
    if (!isUuid(body.idempotencyKey)) {
      return NextResponse.json({ error: 'Taarifa za dau si sahihi.' }, { status: 400 })
    }

    const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
    if (setupError) return NextResponse.json({ error: 'Imeshindikana kuandaa akaunti.' }, { status: 500 })

    const { data, error } = await supabase.rpc('lagobet_mines_start', {
      p_stake_tzs: stake,
      p_mines: mines,
      p_idempotency_key: body.idempotencyKey,
    })
    if (error) {
      const mapped = mapGameRpcError(error.message)
      return NextResponse.json({ error: mapped.error }, { status: mapped.status })
    }
    return NextResponse.json({ game: data }, { status: 201 })
  }

  if (body.action === 'reveal') {
    const tile = Number(body.tile)
    if (!isUuid(body.gameId) || !Number.isSafeInteger(tile) || tile < 0 || tile >= MINES_GRID_SIZE) {
      return NextResponse.json({ error: 'Taarifa za kigae si sahihi.' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('lagobet_mines_reveal', { p_game_id: body.gameId, p_tile: tile })
    if (error) {
      const mapped = mapGameRpcError(error.message)
      return NextResponse.json({ error: mapped.error }, { status: mapped.status })
    }
    return NextResponse.json({ game: data })
  }

  if (body.action === 'cashout') {
    if (!isUuid(body.gameId)) return NextResponse.json({ error: 'Mchezo haukupatikana.' }, { status: 400 })

    const { data, error } = await supabase.rpc('lagobet_mines_cash_out', { p_game_id: body.gameId })
    if (error) {
      const mapped = mapGameRpcError(error.message)
      return NextResponse.json({ error: mapped.error }, { status: mapped.status })
    }
    return NextResponse.json({ game: data })
  }

  return NextResponse.json({ error: 'Kitendo hakijulikani.' }, { status: 400 })
}
