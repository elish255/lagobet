import LagobetApp from '@/components/lagobet-app'
import { getFootballEvents } from '@/lib/server/api-football'
import { getOtherSportsEvents } from '@/lib/server/api-sports'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const supabase = await createClient()
  const [{ data: authData }, footballFeed, otherSportsFeed] = await Promise.all([
    supabase.auth.getUser(),
    getFootballEvents(),
    getOtherSportsEvents(),
  ])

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
      events={[...footballFeed.events, ...otherSportsFeed.events]}
      feedStatuses={{ football: footballFeed.status, ...otherSportsFeed.statuses }}
      user={user ? { id: user.id, phone: user.phone ?? '' } : null}
      walletBalance={walletBalance}
      bettingEligible={bettingEligible}
    />
  )
}
