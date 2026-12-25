import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getRequestIp, allowAuthAttempt } from '@/lib/server/auth-security'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

function secretMatches(candidate: string, expected: string) {
  const left = Buffer.from(candidate)
  const right = Buffer.from(expected)
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right)
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  let body: { phone?: unknown; password?: unknown; bootstrapSecret?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za usanidi si sahihi.' }, { status: 400 })
  }

  const phone = normalizeTanzaniaPhone(String(body.phone ?? ''))
  const password = String(body.password ?? '')
  const secret = String(body.bootstrapSecret ?? '')
  const expectedPhone = normalizeTanzaniaPhone(process.env.LAGOBET_ADMIN_PHONE ?? '')
  const expectedSecret = process.env.LAGOBET_ADMIN_BOOTSTRAP_SECRET ?? ''
  if (!expectedPhone || expectedSecret.length < 32) {
    return NextResponse.json({ error: 'Usanidi wa kwanza wa admin haujakamilika.' }, { status: 503 })
  }
  if (!phone || phone.e164 !== expectedPhone.e164 || password.length < 10 || password.length > 128 || secret.length > 256) {
    return NextResponse.json({ error: 'Taarifa za admin si sahihi.' }, { status: 400 })
  }

  try {
    const admin = createAdminClient()
    const ip = getRequestIp(request)
    const [ipAllowed, phoneAllowed] = await Promise.all([
      allowAuthAttempt(admin, 'admin-bootstrap', `ip:${ip}`, 3, 60 * 60),
      allowAuthAttempt(admin, 'admin-bootstrap', `phone:${phone.e164}`, 3, 60 * 60),
    ])
    if (!ipAllowed || !phoneAllowed) return NextResponse.json({ error: 'Umejaribu mara nyingi. Jaribu tena baadaye.' }, { status: 429 })
    if (!secretMatches(secret, expectedSecret)) return NextResponse.json({ error: 'Taarifa za admin si sahihi.' }, { status: 400 })

    const { data: existingAdmin, error: lookupError } = await admin.from('lagobet_admins').select('user_id').limit(1).maybeSingle()
    if (lookupError) return NextResponse.json({ error: 'Usanidi haupatikani kwa sasa.' }, { status: 503 })
    if (existingAdmin) return NextResponse.json({ error: 'Admin wa kwanza tayari amewekwa.' }, { status: 409 })

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      phone: phone.e164,
      password,
      phone_confirm: true,
      user_metadata: { display_name: 'Admin Lagobet', phone: phone.local },
    })
    if (createError || !created.user) return NextResponse.json({ error: 'Akaunti haikuundwa. Hakiki namba na ujaribu tena.' }, { status: 409 })

    const { data: claimed, error: claimError } = await admin.rpc('lagobet_claim_first_admin', { p_user_id: created.user.id })
    if (claimError || claimed !== true) {
      await admin.auth.admin.deleteUser(created.user.id)
      return NextResponse.json({ error: 'Admin wa kwanza tayari amewekwa. Ingia kwa namba na nenosiri lako.' }, { status: 409 })
    }

    const sessionClient = await createClient()
    const { error: signInError } = await sessionClient.auth.signInWithPassword({ phone: phone.e164, password })
    return NextResponse.json({ created: true, signedIn: !signInError }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Usanidi wa admin haupatikani kwa sasa.' }, { status: 503 })
  }
}
