import { maxOddsForMarket } from '@/lib/markets'
import { isLockedLiveOutcome } from '@/lib/live-odds-lock'
import type { createAdminClient } from '@/lib/supabase/admin'

export type UnavailableReason = 'started' | 'ended' | 'live_odds' | 'market' | 'locked'
export type BetSelectionRef = { event_id: string; market_id: number; outcome: string }
export type UnavailableSelection = BetSelectionRef & { reason: UnavailableReason }

type EventAvailabilityRow = {
  id: string
  status: string
  starts_at: string
  is_active: boolean
  is_demo: boolean
  odds_markets: unknown
  disabled_market_ids: unknown
  home_score: number | null
  away_score: number | null
  score_override_home: number | null
  score_override_away: number | null
}

type StoredMarket = { market_id?: unknown; market_name?: unknown; outcome?: unknown; odds?: unknown }

// Mirrors the checks in the lagobet_place_bet SQL function, which stops at the first failing leg without naming it.
function unavailableReason(event: EventAvailabilityRow | undefined, selection: BetSelectionRef, now: number): UnavailableReason | null {
  if (!event || !event.is_active || event.is_demo) return 'ended'
  const live = event.status === 'live'
  if (!live && event.status !== 'open') return 'ended'
  if (!live && new Date(event.starts_at).getTime() <= now) return 'started'

  const homeScore = event.score_override_home ?? event.home_score
  const awayScore = event.score_override_away ?? event.away_score
  if (live && (homeScore == null || awayScore == null)) return 'live_odds'

  const disabledMarketIds = Array.isArray(event.disabled_market_ids) ? event.disabled_market_ids : []
  if (disabledMarketIds.some((id) => Number(id) === selection.market_id)) return 'market'

  const markets: StoredMarket[] = Array.isArray(event.odds_markets) ? event.odds_markets : []
  const market = markets.find((item) => Number(item.market_id) === selection.market_id && item.outcome === selection.outcome)
  const odds = Number(market?.odds)
  const marketId = Number(market?.market_id)
  const maxOdds = Number.isInteger(marketId)
    ? maxOddsForMarket({ market_id: marketId, market_name: String(market?.market_name ?? '') })
    : 1000
  if (!market || !(odds > 1) || odds > maxOdds) return 'market'

  const locked = isLockedLiveOutcome(
    { status: event.status, home_score: homeScore, away_score: awayScore },
    { market_name: String(market.market_name ?? ''), outcome: selection.outcome },
  )
  return locked ? 'locked' : null
}

export async function findUnavailableSelections(admin: ReturnType<typeof createAdminClient>, selections: BetSelectionRef[]): Promise<UnavailableSelection[]> {
  const { data, error } = await admin
    .from('lagobet_events')
    .select('id, status, starts_at, is_active, is_demo, odds_markets, disabled_market_ids, home_score, away_score, score_override_home, score_override_away')
    .in('id', selections.map((selection) => selection.event_id))
  if (error || !data) return []

  const events = new Map((data as EventAvailabilityRow[]).map((event) => [event.id, event]))
  const now = Date.now()
  return selections.flatMap((selection) => {
    const reason = unavailableReason(events.get(selection.event_id), selection, now)
    return reason ? [{ ...selection, reason }] : []
  })
}
