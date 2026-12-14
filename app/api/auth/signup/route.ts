import { NextRequest, NextResponse } from 'next/server'
import { getRequestIp, allowAuthAttempt } from '@/lib/server/auth-security'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createAdminClient } from '@/lib/supabase/admin'

const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return jsonError('Ombi batili.', 403)

  let body: { phone?: unknown; fullName?: unknown; password?: unknown; adultConfirmed?: unknown; referralCode?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Taarifa za usajili si sahihi.', 400)
  }

  const phone = normalizeTanzaniaPhone(String(body.phone ?? ''))
  const fullName = String(body.fullName ?? '').trim().replace(/\s+/g, ' ')
  const password = String(body.password ?? '')
  const referralCode = String(body.referralCode ?? '').trim().toUpperCase()
  if (!phone || !/^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}'’.-]*)+$/u.test(fullName) || fullName.length > 100 || password.length < 6 || password.length > 128 || body.adultConfirmed !== true) {
    return jsonError('Weka majina kamili na namba sahihi, nenosiri lenye angalau herufi 6, na uthibitishe kuwa una miaka 18 au zaidi.', 400)
  }
  if (referralCode.length > 32) return jsonError('Msimbo wa rufaa si sahihi.', 400)

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
    const ip = getRequestIp(request)
    if (!(await allowAuthAttempt(admin, 'signup', `ip:${ip}`, 5, 60 * 60))
      || !(await allowAuthAttempt(admin, 'signup', `phone:${phone.e164}`, 3, 60 * 60))) {
      return jsonError('Umejaribu mara nyingi. Subiri kisha ujaribu tena.', 429)
    }
  } catch {
    return jsonError('Usajili haupatikani kwa sasa. Jaribu tena baadaye.', 503)
  }

  const reservedAdminPhone = normalizeTanzaniaPhone(process.env.LAGOBET_ADMIN_PHONE ?? '')
  if (reservedAdminPhone?.e164 === phone.e164) {
    const { data: existingAdmin, error: adminLookupError } = await admin.from('lagobet_admins').select('user_id').limit(1).maybeSingle()
    if (adminLookupError) return jsonError('Usajili haupatikani kwa sasa. Jaribu tena baadaye.', 503)
    if (!existingAdmin) return jsonError('Namba hii imehifadhiwa kwa usanidi wa admin kupitia /elly.', 409)
  }

  const { data: codesValid, error: validationError } = await admin.rpc('lagobet_validate_signup_codes', {
    p_referral_code: referralCode || null,
    p_promo_code: null,
  })
  if (validationError) return jsonError('Usajili haupatikani kwa sasa. Jaribu tena baadaye.', 503)
  if (codesValid !== true) return jsonError('Msimbo wa rufaa haupo au umefungwa.', 400)

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    phone: phone.e164,
    password,
    phone_confirm: true,
    user_metadata: { full_name: fullName, display_name: fullName, phone: phone.local },
  })
  if (createError || !created.user) {
    const phoneAlreadyRegistered = createError?.code === 'phone_exists' || /already (been )?registered/i.test(createError?.message ?? '')
    if (phoneAlreadyRegistered) return jsonError('Namba hii tayari imesajiliwa. Ingia kwenye akaunti yako.', 409)
    if (createError?.code === 'weak_password') return jsonError('Nenosiri ni dhaifu. Tumia herufi 6 au zaidi.', 400)
    return jsonError('Imeshindikana kufungua akaunti. Jaribu tena baadaye.', 409)
  }

  const { data: attributed, error: attributionError } = await admin.rpc('lagobet_apply_signup_codes', {
    p_user_id: created.user.id,
    p_referral_code: referralCode || null,
    p_promo_code: null,
  })
  if (attributionError || attributed !== true) {
    await admin.auth.admin.deleteUser(created.user.id)
    return jsonError('Msimbo wa rufaa haupo au umefungwa. Hakuna akaunti iliyoundwa.', 400)
  }

  return NextResponse.json({ created: true }, { status: 201 })
}
