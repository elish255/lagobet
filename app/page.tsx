import LagobetApp from '@/components/lagobet-app'
import { getFootballEvents as getApiFootballEvents } from '@/lib/server/api-football'
import { getFootballEvents as getSportmonksEvents } from '@/lib/server/sportmonks'
import { getOddsApiEvents } from '@/lib/server/the-odds-api'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export default async function Home() {
  const supabase = await createClient()
  const [{ data: authData }, oddsFeed] = await Promise.all([
    supabase.auth.getUser(),
    getOddsApiEvents({ excludeSports: ['football'] }),
  ])
  const apiFootballFeed = await getApiFootballEvents()
  const hasApiFootballOdds = apiFootballFeed.events.some((event) => event.odds_markets.length > 0)
  const footballFeed = hasApiFootballOdds ? apiFootballFeed : await getSportmonksEvents()

  const feedEvents = [...oddsFeed.events, ...footballFeed.events]
  const { data: marketSettings, error: marketSettingsError } = feedEvents.length
    ? await createAdminClient().from('lagobet_events').select('id, disabled_market_ids').in('id', feedEvents.map((event) => event.id))
    : { data: [], error: null }
  const disabledMarketsByEvent = new Map((marketSettings ?? []).map((row) => [row.id, row.disabled_market_ids]))
  const events = feedEvents.map((event) => {
    const disabledMarketIds = disabledMarketsByEvent.get(event.id)
    return {
      ...event,
      disabled_market_ids: marketSettingsError || !disabledMarketIds
        ? (event.odds_markets ?? []).map((market) => market.market_id)
        : disabledMarketIds,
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
