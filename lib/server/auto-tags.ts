import type { OddsMarket } from '@/lib/markets'

const HOT_LIMIT = 60
const BOOSTED_LIMIT = 60
const MIN_HOT_MARKETS = 8
const MAX_BOOSTED_OVERROUND = 1.12

type TaggableEvent = {
  id: string
  status: 'open' | 'live'
  market_count?: number
  odds_markets?: OddsMarket[]
}

function matchResultOverround(markets: OddsMarket[] | undefined) {
  const prices = (markets ?? []).filter((market) => market.market_id === 1 && market.odds > 1)
  if (prices.length !== 3) return null
  return prices.reduce((sum, market) => sum + 1 / market.odds, 0)
}

/**
 * Picks HOT matches by market depth (the providers publish the most markets for the
 * most followed fixtures) and BOOSTED matches by the thinnest 1X2 margin, so the tags
 * stay current without an admin flagging each fixture.
 */
export function computeAutoTags(events: TaggableEvent[]) {
  const hot = new Set(
    events
      .filter((event) => (event.market_count ?? 0) >= MIN_HOT_MARKETS)
      .sort((left, right) => (right.market_count ?? 0) - (left.market_count ?? 0))
      .slice(0, HOT_LIMIT)
      .map((event) => event.id),
  )

  const boosted = new Set(
    events
      .filter((event) => event.status === 'open')
      .map((event) => ({ id: event.id, overround: matchResultOverround(event.odds_markets) }))
      .filter((entry): entry is { id: string; overround: number } => entry.overround != null && entry.overround <= MAX_BOOSTED_OVERROUND)
      .sort((left, right) => left.overround - right.overround)
      .slice(0, BOOSTED_LIMIT)
      .map((entry) => entry.id),
  )

  return { hot, boosted }
}
