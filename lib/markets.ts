export type OddsMarket = { market_id: number; market_name: string; outcome: string; odds: number }

export const marketCategories = [
  { key: 'all', label: 'ALL MARKETS', ids: null as number[] | null },
  { key: 'result', label: 'MATCH RESULT', ids: [1, 2, 3, 13] },
  { key: 'double', label: 'DOUBLE CHANCE', ids: [12, 20, 33] },
  { key: 'handicap', label: 'HANDICAP', ids: [] },
  { key: 'btts', label: 'BOTH TEAMS TO SCORE', ids: [8] },
  { key: 'other', label: 'OTHER MARKETS', ids: [4, 7, 9, 11, 14, 15, 18, 19, 21, 22, 24, 26, 32, 34, 35, 36, 39, 45, 47, 48, 49, 50, 54, 55, 56, 57, 58, 60, 63, 72, 73, 74, 77, 78, 80, 85, 109, 111, 112, 113] },
  { key: 'goals', label: 'GOALS & TOTALS', ids: [5, 6, 16, 17, 38, 40, 41, 42, 46] },
  { key: 'score', label: 'CORRECT SCORE', ids: [10, 31] },
] as const

export function matchesMarketCategory(categoryKey: string, market: OddsMarket): boolean {
  const name = market.market_name.toLowerCase()
  if (categoryKey === 'result') return /1x2|match result|full.?time result|winner/.test(name) || [1, 2, 3, 13].includes(market.market_id)
  if (categoryKey === 'double') return /double chance/.test(name) || [12, 20, 33].includes(market.market_id)
  if (categoryKey === 'handicap') return /handicap|spread|winning margin/.test(name)
  if (categoryKey === 'btts') return /both teams to score|\bbtts\b/.test(name) || market.market_id === 8
  if (categoryKey === 'goals') return /over.?under|total goals|goal line/.test(name) || [5, 6, 16, 17, 38, 40, 41, 42, 46].includes(market.market_id)
  if (categoryKey === 'score') return /correct score|exact score|final score/.test(name) || [10, 31].includes(market.market_id)
  if (categoryKey === 'other') return !matchesMarketCategory('result', market) && !matchesMarketCategory('double', market) && !matchesMarketCategory('handicap', market) && !matchesMarketCategory('btts', market) && !matchesMarketCategory('goals', market) && !matchesMarketCategory('score', market)
  return true
}

export function groupMarketsByName(markets: OddsMarket[]): [string, OddsMarket[]][] {
  const groups = new Map<string, OddsMarket[]>()
  for (const market of markets) {
    const key = `${market.market_id}:${market.market_name}`
    groups.set(key, [...(groups.get(key) ?? []), market])
  }
  return [...groups.entries()]
}
