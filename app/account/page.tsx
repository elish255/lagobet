import { redirect } from 'next/navigation'
import AccountDashboard from '@/components/account-dashboard'
import { createClient } from '@/lib/supabase/server'
import { getPageUser } from '@/lib/server/page-user'
import { loadAccountSummary } from '@/lib/server/account-view'

export default async function AccountPage() {
  const user = await getPageUser()
  if (!user) redirect('/auth?mode=login&next=%2Faccount')

  const supabase = await createClient({ requestDeadlineMs: 4_000 })
  const account = await loadAccountSummary(supabase, user.id)

  return (
    <AccountDashboard
      activityCacheKey={user.id}
      phone={user.phone ?? ''}
      fullName={typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name : ''}
      {...account}
      deposits={[]}
      withdrawals={[]}
      bets={[]}
      transactions={[]}
      jackpotEntries={[]}
    />
  )
}
