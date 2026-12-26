import { createServerClient } from '@supabase/ssr'
import { fetchWithSignal, withRequestDeadline } from '@/lib/request-deadline'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  // Rendering the public form needs no session. Login verifies the submitted
  // password itself; refreshing an old session first only delays recovery.
  const pathname = request.nextUrl.pathname
  // The scheduled endpoint uses its own bearer authentication, never a user session.
  if (pathname === '/api/cron/planned-matches') return response
  if (pathname === '/auth' || pathname === '/api/auth/login' || pathname === '/api/auth/signup') return response

  // Session refresh is not authorization; protected pages and APIs verify users themselves.
  await withRequestDeadline(async (signal) => {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: { fetch: fetchWithSignal(signal) },
        cookieOptions: { secure: process.env.NODE_ENV === 'production' },
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet) {
            if (signal.aborted) return
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
            response = NextResponse.next({ request })
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            )
          },
        },
      },
    )

    await supabase.auth.getUser()
  }, 1_500, undefined)
  return response
}
