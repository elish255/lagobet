import LagobetApp from '@/components/lagobet-app'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const supabase = await createClient()
  const [{ data: authData }, { data: events }] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('lagobet_events')
      .select('id, competition, home_team, away_team, starts_at, status, odds_home, odds_draw, odds_away')
      .eq('is_active', true)
      .in('status', ['open', 'live'])
      .order('starts_at', { ascending: true })
      .limit(60),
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
      events={events ?? []}
      user={user ? { id: user.id, email: user.email ?? '' } : null}
      walletBalance={walletBalance}
      bettingEligible={bettingEligible}
    />
  )
}
