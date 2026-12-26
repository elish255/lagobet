import { NextRequest, NextResponse } from 'next/server'
import { getRequestIp } from '@/lib/server/auth-security'
import { reserveLoginAttempt } from '@/lib/server/login-rate-limit'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createClient as createSessionClient } from '@/lib/supabase/server'
import { withRequestDeadline } from '@/lib/request-deadline'

const jsonError = (error: string, status: number, code?: string) =>
  NextResponse.json({ error, ...(code ? { code } : {}) }, { status })

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return jsonError('Ombi batili.', 403)

  let body: { phone?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Weka namba ya simu na nenosiri.', 400)
  }

  const phone = normalizeTanzaniaPhone(String(body.phone ?? ''))
  const password = String(body.password ?? '')
  if (!phone || password.length === 0 || password.length > 128) {
    return jsonError('Weka namba sahihi ya Tanzania na nenosiri.', 400)
  }

  const startedAt = Date.now()
  let stage: 'rate_limit' | 'password' | 'complete' = 'rate_limit'
  let rateLimitMs: number | null = null
  let attempt: Awaited<ReturnType<typeof reserveLoginAttempt>> | undefined
  let invalidCredentials = false
  try {
    const response = await withRequestDeadline(async (signal) => {
      const ip = getRequestIp(request)
      attempt = await reserveLoginAttempt(ip, phone.e164, signal)
      rateLimitMs = Date.now() - startedAt
      if (!attempt.allowed) {
        return NextResponse.json({
          error: `Kwa usalama wa akaunti, jaribu tena baada ya sekunde ${attempt.retryAfter}.`,
          code: 'RATE_LIMITED',
          retryAfter: attempt.retryAfter,
        }, { status: 429, headers: { 'Retry-After': String(attempt.retryAfter) } })
      }

      // Never attempt authentication if rate-limit checks used the whole budget.
      if (signal.aborted) return jsonError('Huduma ya kuingia inachelewa. Jaribu tena.', 503, 'AUTH_UNAVAILABLE')
      stage = 'password'
      const sessionClient = await createSessionClient({ signal })
      const { error } = await sessionClient.auth.signInWithPassword({ phone: phone.e164, password })
      if (error) {
        if (error.code === 'invalid_credentials') {
          invalidCredentials = true
          return jsonError('Namba au nenosiri si sahihi.', 401, 'INVALID_CREDENTIALS')
        }
        return jsonError('Huduma ya kuingia haipatikani kwa sasa. Jaribu tena baadaye.', 503, 'AUTH_UNAVAILABLE')
      }

      stage = 'complete'
      return NextResponse.json({ signedIn: true })
    }, 10_000, jsonError('Huduma ya kuingia inachelewa. Jaribu tena.', 503, 'AUTH_UNAVAILABLE'))
    const durationMs = Date.now() - startedAt
    if (durationMs >= 1_000 || response.status >= 500) {
      // Only fixed stage labels, durations and HTTP status. Never log submitted
      // credentials, phone/IP, cookies, tokens or raw provider error messages.
      console.warn('[auth-login] Slow or unavailable login', { stage, durationMs, rateLimitMs, status: response.status })
    }
    return response
  } catch {
    console.warn('[auth-login] Login dependency failed', { stage, durationMs: Date.now() - startedAt, rateLimitMs })
    return jsonError('Huduma ya kuingia haipatikani kwa sasa. Jaribu tena baadaye.', 503, 'AUTH_UNAVAILABLE')
  } finally {
    // A successful sign-in or provider timeout is not a bad password attempt.
    // Remove only this request, never another visitor's failures on a shared IP.
    if (attempt?.allowed && !invalidCredentials) {
      try {
        await attempt.release()
      } catch {
        console.warn('[auth-login] Rate limit cleanup unavailable')
      }
    }
  }
}
