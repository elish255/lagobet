import { NextRequest, NextResponse } from 'next/server'
import { allowAuthAttempt, getRequestIp, hashAuthSubject, hashOtp } from '@/lib/server/auth-security'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  let body: { phone?: unknown; otp?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa za uthibitisho si sahihi.' }, { status: 400 })
  }
  const phone = normalizeTanzaniaPhone(String(body.phone ?? ''))
  const otp = String(body.otp ?? '').trim()
  const password = String(body.password ?? '')
  if (!phone || !/^\d{6}$/.test(otp) || password.length < 10 || password.length > 128) {
    return NextResponse.json({ error: 'Weka namba, OTP ya tarakimu 6, na nenosiri lenye angalau herufi 10.' }, { status: 400 })
  }

  try {
    const admin = createAdminClient()
    const ip = getRequestIp(request)
    const phoneHash = hashAuthSubject(phone.e164)
    const [ipAllowed, phoneAllowed] = await Promise.all([
      allowAuthAttempt(admin, 'reset-verify-ip', `ip:${ip}`, 8, 15 * 60),
      allowAuthAttempt(admin, 'reset-verify-phone', `phone:${phone.e164}`, 8, 15 * 60),
    ])
    if (!ipAllowed || !phoneAllowed) return NextResponse.json({ error: 'Umejaribu mara nyingi. Omba OTP mpya baada ya kusubiri.' }, { status: 429 })

    const { data: userId, error: challengeError } = await admin.rpc('lagobet_consume_password_reset', {
      p_phone_hash: phoneHash,
      p_otp_hash: hashOtp(phoneHash, otp),
    })
    if (challengeError || typeof userId !== 'string') {
      return NextResponse.json({ error: 'OTP si sahihi au muda wake umeisha. Omba OTP mpya.' }, { status: 400 })
    }

    const { data: userResult, error: userError } = await admin.auth.admin.getUserById(userId)
    if (userError || !userResult.user) return NextResponse.json({ error: 'Imeshindikana kusasisha nenosiri. Omba OTP mpya.' }, { status: 400 })
    const existingPhone = userResult.user.phone
    if (existingPhone && existingPhone !== phone.e164) {
      return NextResponse.json({ error: 'Namba hii haijalingana na akaunti. Wasiliana na msaada.' }, { status: 409 })
    }

    const attributes = existingPhone
      ? { password }
      : {
          password,
          phone: phone.e164,
          phone_confirm: true,
          user_metadata: { ...userResult.user.user_metadata, phone: phone.local },
        }
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, attributes)
    if (updateError) return NextResponse.json({ error: 'Imeshindikana kusasisha nenosiri. Omba OTP mpya.' }, { status: 400 })
    return NextResponse.json({ updated: true }, { status: 200 })
  } catch {
    return NextResponse.json({ error: 'Huduma ya kuweka nenosiri jipya haipatikani kwa sasa.' }, { status: 503 })
  }
}
