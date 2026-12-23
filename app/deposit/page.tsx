import { redirect } from 'next/navigation'
import DepositPanel from '@/components/deposit-panel'
import { createClient } from '@/lib/supabase/server'
import { getPageUser } from '@/lib/server/page-user'

export default async function DepositPage() {
  const user = await getPageUser()
  if (!user) redirect('/auth?mode=login&next=%2Fdeposit')

  const supabase = await createClient({ requestDeadlineMs: 4_000 })
  const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
  if (setupError) throw new Error('Imeshindikana kuandaa akaunti ya Lagobet.')

  return <DepositPanel />
}
