import { NextRequest, NextResponse } from 'next/server'
import { getRequestIp, allowAuthAttempt } from '@/lib/server/auth-security'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createSessionClient } from '@/lib/supabase/server'
import { withRequestDeadline } from '@/lib/request-deadline'
import { sendSpringTechSms } from '@/lib/server/springtech'

const jsonError = (error: string, status: number, code?: string) =>
  NextResponse.json({ error, ...(code ? { code } : {}) }, { status })

async function establishSession(phone: string, password: string, created: boolean) {
  try {
    return await withRequestDeadline(async (signal) => {
      const sessionClient = await createSessionClient({ signal })
      const { error } = await sessionClient.auth.signInWithPassword({ phone, password })
      if (!error) return NextResponse.json({ created, signedIn: true }, { status: created ? 201 : 200 })
      if (created) return NextResponse.json({ created: true, signedIn: false }, { status: 201 })
      if (error.status === 400 || error.status === 401) {
        return jsonError('Namba au nenosiri si sahihi. Ikiwa uliwahi kusajiliwa, tumia OTP kuweka nenosiri jipya.', 401, 'INVALID_CREDENTIALS')
      }
      return jsonError('Huduma ya kuingia haipatikani kwa sasa. Jaribu tena baadaye.', 503, 'AUTH_UNAVAILABLE')
    }, 3_000, created
      ? NextResponse.json({ created: true, signedIn: false }, { status: 201 })
      : jsonError('Huduma ya kuingia inachelewa. Jaribu kuingia tena.', 503, 'AUTH_UNAVAILABLE'))
  } catch {
    if (created) return NextResponse.json({ created: true, signedIn: false }, { status: 201 })
    return jsonError('Huduma ya kuingia haipatikani kwa sasa. Jaribu tena baadaye.', 503, 'AUTH_UNAVAILABLE')
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return jsonError('Ombi batili.', 403)

  let body: { phone?: unknown; fullName?: unknown; password?: unknown; adultConfirmed?: unknown; referralCode?: unknown; smsMarketingConsent?: unknown }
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
    admin = createAdminClient({ requestDeadlineMs: 5_000 })
    const ip = getRequestIp(request)
    const [ipAllowed, phoneAllowed] = await Promise.all([
      allowAuthAttempt(admin, 'signup', `ip:${ip}`, 5, 60 * 60),
      allowAuthAttempt(admin, 'signup', `phone:${phone.e164}`, 3, 60 * 60),
    ])
    if (!ipAllowed || !phoneAllowed) {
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
  }).catch(() => ({ data: { user: null }, error: { code: 'transport_unknown', message: '' } }))
  if (createError || !created?.user) {
    const phoneAlreadyRegistered = createError?.code === 'phone_exists' || /already (been )?registered/i.test(createError?.message ?? '')
    if (phoneAlreadyRegistered) return establishSession(phone.e164, password, false)
    if (createError?.code === 'weak_password') return jsonError('Nenosiri ni dhaifu. Tumia herufi 6 au zaidi.', 400)
    return jsonError('Usajili haujathibitishwa. Jaribu kuingia kabla ya kutuma usajili mwingine.', 503, 'SIGNUP_UNCERTAIN')
  }

  const { data: attributed, error: attributionError } = await Promise.resolve(admin.rpc('lagobet_apply_signup_codes', {
    p_user_id: created.user.id,
    p_referral_code: referralCode || null,
    p_promo_code: null,
  })).catch(() => ({ data: null, error: { message: 'Attribution unavailable' } }))
  if (attributionError || attributed !== true) {
    const { error: rollbackError } = await admin.auth.admin.deleteUser(created.user.id).catch(() => ({ error: true }))
    if (rollbackError) return jsonError('Usajili haujakamilika. Hali ya akaunti haijathibitishwa; usitume usajili mwingine moja kwa moja.', 503, 'SIGNUP_UNCERTAIN')
    return jsonError('Msimbo wa rufaa haupo au umefungwa. Hakuna akaunti iliyoundwa.', 400)
  }

  const smsConsentAt = body.smsMarketingConsent === true ? new Date().toISOString() : null
  const { data: smsPreference, error: smsPreferenceError } = await admin
    .from('lagobet_profiles')
    .update({
      sms_opt_out: smsConsentAt === null,
      sms_opt_out_at: smsConsentAt === null ? new Date().toISOString() : null,
      sms_marketing_consent_at: smsConsentAt,
    })
    .eq('user_id', created.user.id)
    .select('user_id')
    .maybeSingle()

  if (smsPreferenceError || !smsPreference) {
    console.warn('[signup-sms] preference_save_failed')
  } else if (smsConsentAt) {
    try {
      const delivered = await sendSpringTechSms(
        phone.e164,
        'HONGERA Usajili Wa Lagobet Umekamilika Deposit kuanzia 50,000 upate Bonus Hadi Laki 5 yani 500,000 Hapo hapo.',
        request.nextUrl.origin,
      )
      if (!delivered) console.warn('[signup-sms] delivery_failed')
    } catch {
      console.warn('[signup-sms] delivery_failed')
    }
  }

  return establishSession(phone.e164, password, true)
}
