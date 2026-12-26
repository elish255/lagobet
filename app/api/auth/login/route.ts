import { NextRequest, NextResponse } from 'next/server'
import { getRequestIp, allowLoginAttempt } from '@/lib/server/auth-security'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createClient as createSessionClient } from '@/lib/supabase/server'
import { withRequestDeadline } from '@/lib/request-deadline'

export const maxDuration = 30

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

  const configuredAdminPhone = normalizeTanzaniaPhone(process.env.LAGOBET_ADMIN_PHONE ?? '')
  const isConfiguredAdminLogin = configuredAdminPhone?.e164 === phone.e164
  const ipAttemptLimit = isConfiguredAdminLogin ? 20 : 10
  const phoneAttemptLimit = isConfiguredAdminLogin ? 20 : 5
  const startedAt = Date.now()
  let stage: 'rate_limit' | 'password' | 'complete' = 'rate_limit'
  let rateLimitMs: number | null = null
  try {
    const response = await withRequestDeadline(async (signal) => {
      const ip = getRequestIp(request)
      const [ipAllowed, phoneAllowed] = await Promise.all([
        allowLoginAttempt('login-ip', `ip:${ip}`, ipAttemptLimit, 15 * 60, signal),
        allowLoginAttempt('login-phone', `phone:${phone.e164}`, phoneAttemptLimit, 15 * 60, signal),
      ])
      rateLimitMs = Date.now() - startedAt
      if (!ipAllowed || !phoneAllowed) {
        return jsonError('Kwa usalama wa akaunti, jaribu kuingia tena baada ya muda mfupi.', 429, 'RATE_LIMITED')
      }

      // Never attempt authentication if rate-limit checks used the whole budget.
      if (signal.aborted) return jsonError('Huduma ya kuingia inachelewa. Jaribu tena.', 503, 'AUTH_UNAVAILABLE')
      stage = 'password'
      const sessionClient = await createSessionClient({ signal })
      const { error } = await sessionClient.auth.signInWithPassword({ phone: phone.e164, password })
      if (error) {
        if (error.status === 400 || error.status === 401) {
          return jsonError('Namba au nenosiri si sahihi.', 401, 'INVALID_CREDENTIALS')
        }
        return jsonError('Huduma ya kuingia haipatikani kwa sasa. Jaribu tena baadaye.', 503, 'AUTH_UNAVAILABLE')
      }

      stage = 'complete'
      return NextResponse.json({ signedIn: true })
    }, 25_000, jsonError('Huduma ya kuingia inachelewa. Jaribu tena.', 503, 'AUTH_UNAVAILABLE'))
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
  }
}
