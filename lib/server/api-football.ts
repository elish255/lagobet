export type FootballEvent = {
  id: string
  competition: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open' | 'live'
  odds_home: number
  odds_draw: number | null
  odds_away: number
}

export type FootballFeedStatus = 'ready' | 'missing_key' | 'unavailable' | 'empty'

type ApiFootballOddsResponse = {
  errors?: Record<string, unknown> | string[]
  response?: Array<{
    fixture?: { id?: number; date?: string; status?: { short?: string } }
    league?: { name?: string }
    teams?: { home?: { name?: string }; away?: { name?: string } }
    bookmakers?: Array<{
      bets?: Array<{
        id?: number
        name?: string
        values?: Array<{ value?: string; odd?: string | number }>
      }>
    }>
  }>
}

type OutcomeOdds = { home: number; draw: number | null; away: number }

const API_ROOT = 'https://v3.football.api-sports.io'
const API_CACHE_SECONDS = 3600

function darEsSalaamDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Dar_es_Salaam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

async function fetchOdds(path: string): Promise<ApiFootballOddsResponse | null> {
  const key = process.env.API_FOOTBALL_KEY
  if (!key) return null

  try {
    const response = await fetch(`${API_ROOT}${path}`, {
      headers: { 'x-apisports-key': key },
      next: { revalidate: API_CACHE_SECONDS },
    })
    if (!response.ok) return null

    const data = (await response.json()) as ApiFootballOddsResponse
    if (data.errors && Object.keys(data.errors).length > 0) return null
    return data
  } catch {
    return null
  }
}

function parseOutcomeOdds(bookmakers: NonNullable<ApiFootballOddsResponse['response']>[number]['bookmakers']): OutcomeOdds | null {
  for (const bookmaker of bookmakers ?? []) {
    const market = bookmaker.bets?.find((bet) => bet.id === 1 || bet.name?.toLowerCase() === 'match winner')
    const values = market?.values ?? []
    const oddFor = (outcome: 'home' | 'draw' | 'away') => {
      const value = values.find((item) => item.value?.trim().toLowerCase() === outcome)?.odd
      const parsed = Number(value)
      return Number.isFinite(parsed) && parsed > 1 ? parsed : null
    }
    const home = oddFor('home')
    const draw = oddFor('draw')
    const away = oddFor('away')
    if (home !== null && away !== null) return { home, draw, away }
  }
  return null
}

function mapOdds(response: ApiFootballOddsResponse['response'], status: FootballEvent['status']) {
  return (response ?? []).flatMap((item): FootballEvent[] => {
    const fixtureId = item.fixture?.id
    const home = item.teams?.home?.name
    const away = item.teams?.away?.name
    const startsAt = item.fixture?.date
    const odds = parseOutcomeOdds(item.bookmakers)
    if (!fixtureId || !home || !away || !startsAt || !odds) return []

    return [{
      id: String(fixtureId),
      competition: item.league?.name ?? 'Soka',
      home_team: home,
      away_team: away,
      starts_at: startsAt,
      status,
      odds_home: odds.home,
      odds_draw: odds.draw,
      odds_away: odds.away,
    }]
  })
}

export async function getFootballEvents(): Promise<{ events: FootballEvent[]; status: FootballFeedStatus }> {
  if (!process.env.API_FOOTBALL_KEY) return { events: [], status: 'missing_key' }

  const date = darEsSalaamDate()
  const [upcoming, live] = await Promise.all([
    fetchOdds(`/odds?date=${date}&bet=1&timezone=Africa%2FDar_es_Salaam`),
    fetchOdds('/odds/live?bet=1'),
  ])

  if (!upcoming && !live) return { events: [], status: 'unavailable' }

  const events = new Map<string, FootballEvent>()
  for (const event of mapOdds(upcoming?.response, 'open')) events.set(event.id, event)
  for (const event of mapOdds(live?.response, 'live')) events.set(event.id, event)

  const sortedEvents = [...events.values()].sort((left, right) => {
    if (left.status !== right.status) return left.status === 'live' ? -1 : 1
    return new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime()
  })

  return {
    events: sortedEvents.slice(0, 60),
    status: sortedEvents.length > 0 ? 'ready' : 'empty',
  }
}
