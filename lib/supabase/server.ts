import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { fetchWithSignal } from '@/lib/request-deadline'
import { createDeadlineFetch } from '@/lib/supabase/deadline-fetch'

type ServerClientOptions = { requestDeadlineMs?: number; signal?: AbortSignal }

export async function createClient(options: ServerClientOptions = {}) {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { secure: process.env.NODE_ENV === 'production' },
      ...(options.signal
        ? { global: { fetch: fetchWithSignal(options.signal) } }
        : options.requestDeadlineMs
        ? { global: { fetch: createDeadlineFetch(options.requestDeadlineMs) } }
        : {}),
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          if (options.signal?.aborted) return
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // Server Components cannot write cookies; proxy.ts refreshes sessions.
          }
        },
      },
    },
  )
}
