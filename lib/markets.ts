export type OddsMarket = { market_id: number; market_name: string; outcome: string; odds: number }

export const MAX_STANDARD_MARKET_ODDS = 250
export const MAX_CORRECT_SCORE_ODDS = 250

const SPORTYBET_SCORELINES = new Set([
  '1:0', '2:0', '3:0', '4:0', '2:1', '3:1', '4:1', '3:2', '4:2', '4:3',
  '0:0', '1:1', '2:2', '3:3', '4:4',
  '0:1', '0:2', '0:3', '0:4', '1:2', '1:3', '1:4', '2:3', '2:4', '3:4',
])

export function isSportybetCorrectScoreOutcome(outcome: string) {
  const normalized = outcome.trim().replace('-', ':')
  return normalized === 'other' || SPORTYBET_SCORELINES.has(normalized)
}

export function isCorrectScoreMarket(market: Pick<OddsMarket, 'market_id' | 'market_name'>) {
  return /correct score|exact score|final score/i.test(market.market_name)
}

export function isFullTimeCorrectScoreMarket(market: Pick<OddsMarket, 'market_id' | 'market_name'>) {
  return isCorrectScoreMarket(market) && !/\b(?:1st|first|2nd|second|half|half-time|period|team)\b/i.test(market.market_name)
}

export function maxOddsForMarket(market: Pick<OddsMarket, 'market_id' | 'market_name'>) {
  return isCorrectScoreMarket(market) ? MAX_CORRECT_SCORE_ODDS : MAX_STANDARD_MARKET_ODDS
}

export const marketCategories = [
  { key: 'all', label: 'ALL MARKETS', ids: null as number[] | null },
  { key: 'result', label: 'MATCH RESULT', ids: [1, 2, 3, 13] },
  { key: 'double', label: 'DOUBLE CHANCE', ids: [12, 20, 33] },
  { key: 'handicap', label: 'HANDICAP', ids: [] },
  { key: 'btts', label: 'BOTH TEAMS TO SCORE', ids: [8] },
  { key: 'other', label: 'OTHER MARKETS', ids: [4, 7, 9, 11, 14, 15, 18, 19, 21, 22, 24, 26, 32, 34, 35, 36, 39, 45, 47, 48, 49, 50, 54, 55, 56, 57, 58, 60, 63, 72, 73, 74, 77, 78, 80, 85, 109, 111, 112, 113] },
  { key: 'goals', label: 'GOALS & TOTALS', ids: [5, 6, 16, 17, 38, 40, 41, 42, 46] },
  { key: 'score', label: 'CORRECT SCORE', ids: [] }
] as const

export function matchesMarketCategory(categoryKey: string, market: OddsMarket): boolean {
  const name = market.market_name.toLowerCase()
  if (categoryKey === 'result') return /1x2|match result|full.?time result|winner/.test(name) || [1, 2, 3, 13].includes(market.market_id)
  if (categoryKey === 'double') return /double chance/.test(name) || [12, 20, 33].includes(market.market_id)
  if (categoryKey === 'handicap') return /handicap|spread|winning margin/.test(name)
  if (categoryKey === 'btts') return /both teams to score|\bbtts\b/.test(name) || market.market_id === 8
  if (categoryKey === 'goals') return /over.?under|total goals|goal line/.test(name) || [5, 6, 16, 17, 38, 40, 41, 42, 46].includes(market.market_id)
  if (categoryKey === 'score') return isCorrectScoreMarket(market)
  if (categoryKey === 'other') return !matchesMarketCategory('result', market) && !matchesMarketCategory('double', market) && !matchesMarketCategory('handicap', market) && !matchesMarketCategory('btts', market) && !matchesMarketCategory('goals', market) && !matchesMarketCategory('score', market)
  return true
}

export type ListMarketTab = 'result' | 'goals' | 'double' | 'btts'

export const LIST_MARKET_TABS: { key: ListMarketTab; label: string; columns: string[] }[] = [
  { key: 'result', label: '1X2', columns: ['1', 'X', '2'] },
  { key: 'goals', label: 'Over/Under', columns: ['Over 2.5', 'Under 2.5'] },
  { key: 'double', label: 'DC', columns: ['1X', '12', 'X2'] },
  { key: 'btts', label: 'GG/NG', columns: ['GG', 'NG'] },
]

const PERIOD_OR_TEAM_MARKET = /half|1st|2nd|team|corner|card|period|quarter|set|result|range|exact/i

// Maps a market outcome to its column in the compact list view, or null when it is not a list market.
export function listColumnFor(tab: Exclude<ListMarketTab, 'result'>, market: OddsMarket, home: string, away: string): string | null {
  if (!matchesMarketCategory(tab, market) || PERIOD_OR_TEAM_MARKET.test(market.market_name.replace(/both teams/i, ''))) return null
  const outcome = market.outcome.trim().toLowerCase()
  if (tab === 'goals') {
    const line = outcome.match(/^(over|under)\s*2\.5$/)
    return line ? (line[1] === 'over' ? 'Over 2.5' : 'Under 2.5') : null
  }
  if (tab === 'btts') return outcome === 'yes' ? 'GG' : outcome === 'no' ? 'NG' : null
  const sides = outcome.split(/\s+or\s+|\s*\/\s*/).map((side) => {
    if (side === 'home' || side === home.toLowerCase() || side === '1') return '1'
    if (side === 'draw' || side === 'x') return 'X'
    if (side === 'away' || side === away.toLowerCase() || side === '2') return '2'
    return null
  })
  if (sides.length !== 2 || sides.some((side) => side === null)) return null
  const label = [...sides].sort((left, right) => ['1', 'X', '2'].indexOf(left!) - ['1', 'X', '2'].indexOf(right!)).join('')
  return ['1X', '12', 'X2'].includes(label) ? label : null
}

export function isListMarket(market: OddsMarket, home: string, away: string) {
  return matchesMarketCategory('result', market)
    || listColumnFor('goals', market, home, away) !== null
    || listColumnFor('double', market, home, away) !== null
    || listColumnFor('btts', market, home, away) !== null
}

export function groupMarketsByName(markets: OddsMarket[]): [string, OddsMarket[]][] {
  const groups = new Map<string, OddsMarket[]>()
  for (const market of markets) {
    const key = `${market.market_id}:${market.market_name}`
    groups.set(key, [...(groups.get(key) ?? []), market])
  }
  return [...groups.entries()]
}
