import { redirect } from 'next/navigation'
import DepositPanel from '@/components/deposit-panel'
import { createClient } from '@/lib/supabase/server'

export default async function DepositPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth?mode=login&next=%2Fdeposit')

  const { error: setupError } = await supabase.rpc('lagobet_ensure_account')
  if (setupError) throw new Error('Imeshindikana kuandaa akaunti ya Lagobet.')

  return <DepositPanel />
}
