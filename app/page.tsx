import LagobetApp from '@/components/lagobet-app'
import { getFootballEvents as getApiFootballEvents } from '@/lib/server/api-football'
import { getFootballEvents as getSportmonksEvents } from '@/lib/server/sportmonks'
import { getOddsApiEvents } from '@/lib/server/the-odds-api'
import { getOddsRelaySoccerEvents } from '@/lib/server/oddsrelay'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Home() {
  const supabase = await createClient()
  const [{ data: authData }, apiFootballFeed, oddsRelayEvents] = await Promise.all([
    supabase.auth.getUser(),
    getApiFootballEvents(),
    getOddsRelaySoccerEvents(),
  ])
  const hasApiFootballOdds = apiFootballFeed.events.some((event) => event.odds_markets.length > 0)
  const primaryFootballFeed = hasApiFootballOdds ? apiFootballFeed : await getSportmonksEvents()
  const hasPrimaryFootballEvents = primaryFootballFeed.events.length > 0
  const oddsFeed = await getOddsApiEvents()
  const oddsFootballEvents = oddsFeed.events.filter((event) => event.sport === 'football')
  const isSameFootballMatch = (left: { home_team: string; away_team: string }, right: { home_team: string; away_team: string }) =>
    left.home_team.toLowerCase() === right.home_team.toLowerCase() && left.away_team.toLowerCase() === right.away_team.toLowerCase()
  const liveOddsFootballEvents = oddsFootballEvents.filter((event) =>
    event.status === 'live' && !primaryFootballFeed.events.some((primary) => isSameFootballMatch(primary, event)),
  )
  const isAlreadyListed = (event: { home_team: string; away_team: string }, listed: { home_team: string; away_team: string }[]) =>
    listed.some((item) => isSameFootballMatch(item, event))
  const oddsRelayOnlyEvents = oddsRelayEvents.filter((event) =>
    !isAlreadyListed(event, [...primaryFootballFeed.events, ...liveOddsFootballEvents]),
  )
  const footballFeed = hasPrimaryFootballEvents
    ? { events: [...primaryFootballFeed.events, ...liveOddsFootballEvents, ...oddsRelayOnlyEvents], status: primaryFootballFeed.status }
    : {
        events: [...oddsFootballEvents, ...oddsRelayEvents.filter((event) => !isAlreadyListed(event, oddsFootballEvents))],
        status: oddsFeed.statuses.football,
      }

  const feedEvents = [...oddsFeed.events.filter((event) => event.sport !== 'football'), ...footballFeed.events]
  const storedEventIds = feedEvents.map((event) => event.id).filter((id) => UUID_PATTERN.test(id))
  const { data: marketSettings, error: marketSettingsError } = storedEventIds.length
    ? await createAdminClient().from('lagobet_events').select('id, disabled_market_ids').in('id', storedEventIds)
    : { data: [], error: null }
  const disabledMarketsByEvent = new Map((marketSettings ?? []).map((row) => [row.id, row.disabled_market_ids]))
  const events = feedEvents.map((event) => {
    const disabledMarketIds = disabledMarketsByEvent.get(event.id)
    return {
      ...event,
      disabled_market_ids: marketSettingsError
        ? (event.odds_markets ?? []).map((market) => market.market_id)
        : disabledMarketIds ?? [],
    }
  })
  const feedStatuses = {
    ...oddsFeed.statuses,
    football: footballFeed.status,
  }

  const user = authData.user
  let walletBalance: number | null = null

  if (user) {
    const { data: wallet } = await supabase.from('lagobet_wallets').select('balance_tzs').eq('user_id', user.id).maybeSingle()
    walletBalance = wallet ? Number(wallet.balance_tzs) : null
  }

  return (
    <LagobetApp
      events={events}
      feedStatuses={feedStatuses}
      user={user ? { id: user.id, phone: user.phone ?? '' } : null}
      walletBalance={walletBalance}
    />
  )
}
