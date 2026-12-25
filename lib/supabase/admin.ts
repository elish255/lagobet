import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { fetchWithSignal } from '@/lib/request-deadline'
import { createDeadlineFetch } from '@/lib/supabase/deadline-fetch'

type AdminClientOptions = { requestDeadlineMs?: number; signal?: AbortSignal }

export function createAdminClient(options: AdminClientOptions = {}) {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !secret) {
    throw new Error('Supabase server credentials are not configured')
  }

  return createSupabaseClient(url, secret, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    ...(options.signal
      ? { global: { fetch: fetchWithSignal(options.signal) } }
      : options.requestDeadlineMs
        ? { global: { fetch: createDeadlineFetch(options.requestDeadlineMs) } }
        : {}),
  })
}
