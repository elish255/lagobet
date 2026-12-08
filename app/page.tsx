import LagobetApp from '@/components/lagobet-app'
import { loadMatchFeed, loadWalletBalance } from '@/lib/server/home-data'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const supabase = await createClient()
  const { data: authData } = await supabase.auth.getUser()
  const user = authData.user
  const userId = user?.id ?? null

  return (
    <LagobetApp
      feed={loadMatchFeed(userId)}
      walletBalance={loadWalletBalance(userId)}
      user={user ? { id: user.id, phone: user.phone ?? '' } : null}
    />
  )
}
