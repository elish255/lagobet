import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { withRequestDeadline } from '@/lib/request-deadline'

// Request-scoped only: never share a visitor's verified identity across requests.
// This is for page presentation, not authorization of API actions.
export const getPageUser = cache(async () => withRequestDeadline(async (signal) => {
  const supabase = await createClient({ signal })
  const { data: { user } } = await supabase.auth.getUser()
  return user
}, 1_500, null))
