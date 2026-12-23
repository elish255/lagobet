import { NextRequest, NextResponse } from 'next/server'
import { getRequestIp, allowAuthAttempt } from '@/lib/server/auth-security'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createAdminClient } from '@/lib/supabase/admin'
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

  try {
    return await withRequestDeadline(async (signal) => {
      const admin = createAdminClient({ signal })
      const ip = getRequestIp(request)
      const [ipAllowed, phoneAllowed] = await Promise.all([
        allowAuthAttempt(admin, 'login-ip', `ip:${ip}`, 10, 15 * 60),
        allowAuthAttempt(admin, 'login-phone', `phone:${phone.e164}`, 5, 15 * 60),
      ])
      if (!ipAllowed || !phoneAllowed) {
        return jsonError('Umejaribu mara nyingi. Subiri kisha ujaribu tena.', 429, 'RATE_LIMITED')
      }

      // Never attempt authentication if rate-limit checks used the whole budget.
      if (signal.aborted) return jsonError('Huduma ya kuingia inachelewa. Jaribu tena.', 503, 'AUTH_UNAVAILABLE')
      const sessionClient = await createSessionClient({ signal })
      const { error } = await sessionClient.auth.signInWithPassword({ phone: phone.e164, password })
      if (error) {
        if (error.status === 400 || error.status === 401) {
          return jsonError('Namba au nenosiri si sahihi.', 401, 'INVALID_CREDENTIALS')
        }
        return jsonError('Huduma ya kuingia haipatikani kwa sasa. Jaribu tena baadaye.', 503, 'AUTH_UNAVAILABLE')
      }

      return NextResponse.json({ signedIn: true })
    }, 10_000, jsonError('Huduma ya kuingia inachelewa. Jaribu tena.', 503, 'AUTH_UNAVAILABLE'))
  } catch {
    return jsonError('Huduma ya kuingia haipatikani kwa sasa. Jaribu tena baadaye.', 503, 'AUTH_UNAVAILABLE')
  }
}
