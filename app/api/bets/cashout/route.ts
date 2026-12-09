import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const reasonMessages: Record<string, string> = {
  bet_not_found: 'Dau hili halipatikani.',
  already_cashed_out: 'Dau hili tayari limelipwa kwa cash out.',
  bet_not_open: 'Dau hili halipo tena kwenye hali ya kucheza.',
  match_closed: 'Cash out haipatikani kwa mechi hii kwa sasa.',
  market_suspended: 'Soko la dau hili limesimamishwa kwa sasa.',
  odds_unavailable: 'Odds za sasa hazipatikani kwa dau hili.',
  value_too_low: 'Thamani ya cash out ni ndogo sana kwa sasa.',
}

function reasonMessage(reason: unknown) {
  return (typeof reason === 'string' && reasonMessages[reason]) || 'Cash out haipatikani kwa sasa.'
}

export async function GET(request: NextRequest) {
  const betId = request.nextUrl.searchParams.get('betId') ?? ''
  if (!uuidPattern.test(betId)) return NextResponse.json({ error: 'Dau si sahihi.' }, { status: 400 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  const { data, error } = await supabase.rpc('lagobet_bet_cashout_quote', { p_bet_id: betId })
  if (error) return NextResponse.json({ error: 'Imeshindikana kupata thamani ya cash out.' }, { status: 500 })

  const quote = data as { available: boolean; reason: string | null; amount_tzs?: number | string }
  return NextResponse.json({
    available: quote.available === true,
    amountTzs: quote.available ? Number(quote.amount_tzs) : null,
    message: quote.available ? null : reasonMessage(quote.reason),
  })
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza ili kufanya cash out.' }, { status: 401 })

  let body: { betId?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za ombi si sahihi.' }, { status: 400 })
  }
  const betId = String(body.betId ?? '')
  if (!uuidPattern.test(betId)) return NextResponse.json({ error: 'Dau si sahihi.' }, { status: 400 })

  const { data, error } = await supabase.rpc('lagobet_cashout_bet', { p_bet_id: betId })
  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('cash out not available')) {
      const reason = Object.keys(reasonMessages).find((key) => message.includes(key))
      return NextResponse.json({ error: reasonMessage(reason) }, { status: 409 })
    }
    if (message.includes('bet not found')) return NextResponse.json({ error: reasonMessage('bet_not_found') }, { status: 404 })
    return NextResponse.json({ error: 'Imeshindikana kufanya cash out. Jaribu tena.' }, { status: 500 })
  }

  return NextResponse.json({ amountTzs: Number(data) }, { status: 200 })
}
