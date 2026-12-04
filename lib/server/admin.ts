import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function getAdminContext() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { user: null, admin: null, isAdmin: false, error: null }

  const admin = createAdminClient()
  const { data: membership, error } = await admin
    .from('lagobet_admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle()

  return { user, admin, isAdmin: Boolean(membership), error }
}
