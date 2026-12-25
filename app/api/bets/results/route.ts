import { after, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { syncFinishedFixtureScores } from '@/lib/server/fixture-scores'

export const dynamic = 'force-dynamic'

const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ results: [] }, { status: 401 })

  after(() => syncFinishedFixtureScores().catch((error) => {
    console.error('[bets/results] Fixture score sync failed:', error)
  }))

  const { data, error } = await supabase
    .from('lagobet_bets')
    .select('id, status, stake_tzs, total_odds, possible_payout_tzs, settled_at, lagobet_bet_selections(count)')
    .eq('user_id', user.id)
    .in('status', ['won', 'lost'])
    .gte('settled_at', new Date(Date.now() - LOOKBACK_MS).toISOString())
    .order('settled_at', { ascending: false })
    .limit(10)

  if (error) return NextResponse.json({ error: 'Imeshindikana kupata matokeo.' }, { status: 500 })

  const results = (data ?? []).map((bet) => ({
    id: bet.id,
    status: bet.status as 'won' | 'lost',
    stake: Number(bet.stake_tzs),
    totalOdds: Number(bet.total_odds),
    payout: Number(bet.possible_payout_tzs),
    settledAt: bet.settled_at,
    selections: (bet.lagobet_bet_selections as unknown as Array<{ count: number }>)?.[0]?.count ?? 0,
  }))
  return NextResponse.json({ results }, { headers: { 'Cache-Control': 'no-store' } })
}
