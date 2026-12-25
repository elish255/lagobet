import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { syncFinishedFixtureScores } from '@/lib/server/fixture-scores'

type SelectionRow = {
  event_id: string
  market_id: number | null
  market_name: string | null
  outcome: string
  odds_at_placement: number | string | null
  result: string | null
  score: string | null
}

type EventRow = {
  id: string
  competition: string | null
  home_team: string
  away_team: string
  starts_at: string | null
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  await syncFinishedFixtureScores().catch((error) => {
    console.error('[bets/history] Fixture score sync failed:', error)
  })

  const { data, error } = await supabase
    .from('lagobet_bets')
    .select('id, stake_tzs, total_odds, possible_payout_tzs, status, created_at, cashed_out_at, cashout_tzs, lagobet_bet_selections(event_id, market_id, market_name, outcome, odds_at_placement, result, score)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return NextResponse.json({ error: 'Dau hazikupatikana kwa sasa.' }, { status: 500 })

  const bets = data ?? []
  const { data: hiddenRows, error: hiddenError } = await supabase
    .from('lagobet_bet_history_hidden')
    .select('bet_id')
    .eq('user_id', user.id)
  if (hiddenError) return NextResponse.json({ error: 'Historia ya dau haikupatikana kwa sasa.' }, { status: 500 })
  const hiddenBetIds = new Set((hiddenRows ?? []).map((row) => row.bet_id))
  const visibleBets = bets.filter((bet) => !hiddenBetIds.has(bet.id))
  const selectionsByBet = visibleBets.map((bet) => (bet.lagobet_bet_selections ?? []) as unknown as SelectionRow[])
  const eventIds = [...new Set(selectionsByBet.flat().map((selection) => selection.event_id))]
  const admin = createAdminClient()

  const [eventsResult, walletResult] = await Promise.all([
    eventIds.length > 0
      ? admin.from('lagobet_events').select('id, competition, home_team, away_team, starts_at').in('id', eventIds)
      : Promise.resolve({ data: [] as EventRow[] }),
    admin.from('lagobet_wallets').select('balance_tzs').eq('user_id', user.id).maybeSingle(),
  ])
  const eventsById = new Map(((eventsResult.data ?? []) as EventRow[]).map((event) => [event.id, event]))

  return NextResponse.json({
    balanceTzs: walletResult.error || !walletResult.data ? null : Number(walletResult.data.balance_tzs),
    bets: visibleBets.map(({ lagobet_bet_selections: _selections, ...bet }, index) => ({
      ...bet,
      selections: selectionsByBet[index].map((selection) => {
        const event = eventsById.get(selection.event_id)
        return {
          eventId: selection.event_id,
          marketId: selection.market_id,
          match: event ? `${event.home_team} vs ${event.away_team}` : 'Mechi haijulikani',
          competition: event?.competition ?? '',
          startsAt: event?.starts_at ?? null,
          marketName: selection.market_name ?? '',
          outcome: selection.outcome,
          odds: Number(selection.odds_at_placement ?? 0),
          result: selection.result ?? 'pending',
          score: selection.score,
        }
      }),
    })),
  })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  const body = await request.json().catch(() => null) as { betIds?: unknown } | null
  if (!body || !Array.isArray(body.betIds) || body.betIds.length < 1 || body.betIds.length > 200) {
    return NextResponse.json({ error: 'Chagua dau 1 hadi 200.' }, { status: 400 })
  }

  const betIds = [...new Set(body.betIds)]
  if (betIds.some((id) => typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) {
    return NextResponse.json({ error: 'Orodha ya dau si sahihi.' }, { status: 400 })
  }

  const { data: ownedBets, error: betsError } = await supabase
    .from('lagobet_bets')
    .select('id, status, cashed_out_at')
    .eq('user_id', user.id)
    .in('id', betIds as string[])
  if (betsError) return NextResponse.json({ error: 'Imeshindikana kuthibitisha dau.' }, { status: 500 })
  if ((ownedBets ?? []).length !== betIds.length) {
    return NextResponse.json({ error: 'Baadhi ya dau hazipatikani.' }, { status: 404 })
  }
  if ((ownedBets ?? []).some((bet) => bet.status === 'placed' && !bet.cashed_out_at)) {
    return NextResponse.json({ error: 'Dau zilizo wazi haziwezi kuondolewa kwenye historia.' }, { status: 400 })
  }

  const { data: existingRows, error: existingError } = await supabase
    .from('lagobet_bet_history_hidden')
    .select('bet_id')
    .eq('user_id', user.id)
    .in('bet_id', betIds as string[])
  if (existingError) return NextResponse.json({ error: 'Imeshindikana kusasisha historia.' }, { status: 500 })

  const existingIds = new Set((existingRows ?? []).map((row) => row.bet_id))
  const rowsToHide = (betIds as string[])
    .filter((id) => !existingIds.has(id))
    .map((bet_id) => ({ user_id: user.id, bet_id }))

  if (rowsToHide.length > 0) {
    const { error: insertError } = await supabase.from('lagobet_bet_history_hidden').insert(rowsToHide)
    if (insertError) return NextResponse.json({ error: 'Imeshindikana kuondoa dau kwenye historia.' }, { status: 500 })
  }

  return NextResponse.json({ hiddenCount: betIds.length })
}
