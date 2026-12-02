import type { SportsEvent, OddsMarket } from '@/lib/server/the-odds-api'

type OddsRelayBack = { bookmaker: string; price: number }
type OddsRelayOutcome = { name: string; back?: OddsRelayBack[] }
type OddsRelayMarket = { key: string; outcomes?: OddsRelayOutcome[] }
type OddsRelayEvent = {
  event_id: string
  sport_key: string
  sport_title: string
  competition_key?: string
  commence_time: string
  home_team?: string
  away_team?: string
  markets?: OddsRelayMarket[]
}
type OddsRelayResponse = { data?: OddsRelayEvent[] }

const API_ROOT = 'https://api.oddsrelay.io'
const CACHE_SECONDS = 60
const MAX_EVENTS = 60

const marketNames: Record<string, { id: number; name: string }> = {
  h2h: { id: 1, name: 'Mshindi wa mechi' },
}

function bestBackPrice(outcome: OddsRelayOutcome) {
  const prices = (outcome.back ?? [])
    .map((back) => Number(back.price))
    .filter((price) => Number.isFinite(price) && price > 1 && price <= 1000)
  return prices.length > 0 ? Math.max(...prices) : null
}

function mapMarkets(event: OddsRelayEvent) {
  const markets: OddsMarket[] = []
  for (const market of event.markets ?? []) {
    const known = marketNames[market.key]
    if (!known) continue
    for (const outcome of market.outcomes ?? []) {
      const odds = bestBackPrice(outcome)
      if (!outcome.name || odds === null) continue
      markets.push({ market_id: known.id, market_name: known.name, outcome: outcome.name, odds })
    }
  }
  return markets
}

function mapEvent(event: OddsRelayEvent): SportsEvent | null {
  if (!event.event_id || !event.home_team || !event.away_team) return null
  const kickoff = new Date(event.commence_time)
  if (!Number.isFinite(kickoff.getTime())) return null

  const odds_markets = mapMarkets(event)
  const findOdds = (team: string) => odds_markets.find((item) => item.outcome.toLowerCase() === team.toLowerCase())?.odds ?? null
  const odds_draw = odds_markets.find((item) => /^(draw|tie|x)$/i.test(item.outcome))?.odds ?? null

  return {
    id: `oddsrelay:${event.event_id}`,
    sport: 'football',
    competition: event.sport_title || event.competition_key || 'Soka',
    home_team: event.home_team,
    away_team: event.away_team,
    starts_at: kickoff.toISOString(),
    status: kickoff.getTime() <= Date.now() ? 'live' : 'open',
    odds_home: findOdds(event.home_team),
    odds_draw,
    odds_away: findOdds(event.away_team),
    odds_markets,
  }
}

export async function getOddsRelaySoccerEvents(): Promise<SportsEvent[]> {
  const key = process.env.ODDSRELAY_API_KEY
  if (!key) return []

  const url = new URL(`${API_ROOT}/v2/odds/standard`)
  url.searchParams.set('region', 'uk')
  url.searchParams.set('sports', 'soccer')
  url.searchParams.set('markets', 'h2h')

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      next: { revalidate: CACHE_SECONDS },
    })
    if (!response.ok) return []
    const payload = (await response.json()) as OddsRelayResponse
    return (payload.data ?? [])
      .flatMap((event) => {
        const mapped = mapEvent(event)
        return mapped ? [mapped] : []
      })
      .sort((left, right) => new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime())
      .slice(0, MAX_EVENTS)
  } catch {
    return []
  }
}
