const HOME_OUTCOMES = ['home', '1', '1 (home)']
const AWAY_OUTCOMES = ['away', '2', '2 (away)']
const LEADING_SIDE_MARKET = /1x2|match result|full.?time result|winner|\b[12]\s?up\b/i

type LiveOddsEvent = {
  status: string
  home_score?: number | null
  away_score?: number | null
}

type LiveOddsMarket = {
  market_name: string
  outcome: string
}

export function isLockedLiveOutcome(event: LiveOddsEvent, market: LiveOddsMarket) {
  if (event.status !== 'live') return false
  if (event.home_score == null || event.away_score == null) return true
  if (event.home_score === event.away_score) return false
  if (!LEADING_SIDE_MARKET.test(market.market_name)) return false

  const leadingOutcomes = event.home_score > event.away_score ? HOME_OUTCOMES : AWAY_OUTCOMES
  return leadingOutcomes.includes(market.outcome.trim().toLowerCase())
}
