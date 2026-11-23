import LagobetApp from '@/components/lagobet-app'
import { getFootballEvents } from '@/lib/server/api-football'
import { getOddsApiEvents } from '@/lib/server/the-odds-api'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const supabase = await createClient()
  const [{ data: authData }, oddsFeed, footballFeed] = await Promise.all([
    supabase.auth.getUser(),
    getOddsApiEvents(),
    getFootballEvents(),
  ])

  const oddsApiFootballEvents = oddsFeed.events.filter((event) => event.sport === 'football')
  const footballMarketKinds = new Set(footballFeed.events.flatMap((event) => event.odds_markets.map((market) => market.market_id))).size
  const oddsApiFootballMarketKinds = new Set(oddsApiFootballEvents.flatMap((event) => event.odds_markets.map((market) => market.market_id))).size
  const useApiSportsFootball = footballMarketKinds > oddsApiFootballMarketKinds || (footballMarketKinds === oddsApiFootballMarketKinds && footballFeed.events.length > 0)
  const footballEvents = useApiSportsFootball ? footballFeed.events : oddsApiFootballEvents
  const events = [...oddsFeed.events.filter((event) => event.sport !== 'football'), ...footballEvents]
  const feedStatuses = {
    ...oddsFeed.statuses,
    football: useApiSportsFootball ? footballFeed.status : oddsFeed.statuses.football,
  }

  const user = authData.user
  let walletBalance: number | null = null
  let bettingEligible = false

  if (user) {
    const [{ data: wallet }, { data: profile }] = await Promise.all([
      supabase.from('lagobet_wallets').select('balance_tzs').eq('user_id', user.id).maybeSingle(),
      supabase.from('lagobet_profiles').select('age_verified, kyc_status').eq('user_id', user.id).maybeSingle(),
    ])
    walletBalance = wallet ? Number(wallet.balance_tzs) : null
    bettingEligible = profile?.age_verified === true && profile.kyc_status === 'approved'
  }

  return (
    <LagobetApp
      events={events}
      feedStatuses={feedStatuses}
      user={user ? { id: user.id, phone: user.phone ?? '' } : null}
      walletBalance={walletBalance}
      bettingEligible={bettingEligible}
    />
  )
}
