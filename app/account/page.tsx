import { redirect } from 'next/navigation'
import AccountDashboard from '@/components/account-dashboard'
import { createClient } from '@/lib/supabase/server'

export default async function AccountPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth?mode=login&next=%2Faccount')

  const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
  if (setupError) throw new Error('Imeshindikana kuandaa akaunti ya Lagobet.')

  const [profileResult, walletResult, depositsResult, betsResult, transactionsResult, withdrawalsResult] = await Promise.all([
    supabase.from('lagobet_profiles').select('display_name, username, referral_code, kyc_status, age_verified').eq('user_id', user.id).maybeSingle(),
    supabase.from('lagobet_wallets').select('balance_tzs').eq('user_id', user.id).maybeSingle(),
    supabase.from('lagobet_deposits').select('id, amount_tzs, status, created_at, provider_reference').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
    supabase.from('lagobet_bets').select('id, stake_tzs, total_odds, possible_payout_tzs, status, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
    supabase.from('lagobet_wallet_transactions').select('id, kind, delta_tzs, balance_after_tzs, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
    supabase.from('lagobet_withdrawals').select('id, amount_tzs, status, created_at, provider_reference').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
  ])

  return (
    <AccountDashboard
      phone={user.phone ?? ''}
      displayName={profileResult.data?.display_name ?? ''}
      username={profileResult.data?.username ?? ''}
      referralCode={profileResult.data?.referral_code ?? ''}
      profileStatus={profileResult.data?.kyc_status ?? 'pending'}
      canTransact={profileResult.data?.age_verified === true && profileResult.data?.kyc_status === 'approved'}
      balance={Number(walletResult.data?.balance_tzs ?? 0)}
      deposits={depositsResult.data ?? []}
      withdrawals={withdrawalsResult.data ?? []}
      bets={betsResult.data ?? []}
      transactions={transactionsResult.data ?? []}
    />
  )
}
