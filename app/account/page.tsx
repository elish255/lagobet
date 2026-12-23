import { redirect } from 'next/navigation'
import AccountDashboard from '@/components/account-dashboard'
import { createClient } from '@/lib/supabase/server'
import { getPageUser } from '@/lib/server/page-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { reconcilePendingSplashPayDeposits } from '@/lib/server/splashpay'
import { loadAccountView } from '@/lib/server/account-view'

export default async function AccountPage() {
  const user = await getPageUser()
  if (!user) redirect('/auth?mode=login&next=%2Faccount')

  const supabase = await createClient({ requestDeadlineMs: 4_000 })
  const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
  if (setupError) throw new Error('Imeshindikana kuandaa akaunti ya Lagobet.')

  const admin = createAdminClient({ requestDeadlineMs: 4_000 })
  await reconcilePendingSplashPayDeposits(admin, user.id)

  const account = await loadAccountView(supabase, admin, user.id)

  return (
    <AccountDashboard
      phone={user.phone ?? ''}
      fullName={typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name : ''}
      {...account}
    />
  )
}
