import { randomInt } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { allowAuthAttempt, getRequestIp, hashAuthSubject, hashOtp } from '@/lib/server/auth-security'
import { sendSpringTechOtp } from '@/lib/server/springtech'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createAdminClient } from '@/lib/supabase/admin'

const genericMessage = 'Ikiwa namba hii imesajiliwa, utapokea SMS yenye msimbo wa kuweka nenosiri jipya.'

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  let body: { phone?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Weka namba ya simu iliyosajiliwa.' }, { status: 400 })
  }
  const phone = normalizeTanzaniaPhone(String(body.phone ?? ''))
  if (!phone) return NextResponse.json({ error: 'Weka namba sahihi ya simu ya Tanzania.' }, { status: 400 })
  if (!process.env.SPRINGTECH_API_KEY || !process.env.SPRINGTECH_API_SECRET) {
    return NextResponse.json({ error: 'Huduma ya SMS haijasanidiwa kwa sasa.' }, { status: 503 })
  }

  try {
    const admin = createAdminClient()
    const ip = getRequestIp(request)
    const phoneHash = hashAuthSubject(phone.e164)
    const [ipAllowed, phoneAllowed] = await Promise.all([
      allowAuthAttempt(admin, 'reset-send-ip', `ip:${ip}`, 5, 30 * 60),
      allowAuthAttempt(admin, 'reset-send-phone', `phone:${phone.e164}`, 3, 30 * 60),
    ])
    if (!ipAllowed || !phoneAllowed) return NextResponse.json({ message: genericMessage }, { status: 200 })

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0')
    const { data: issued, error } = await admin.rpc('lagobet_create_password_reset_challenge', {
      p_phone_e164: phone.e164,
      p_phone_local: phone.local,
      p_phone_hash: phoneHash,
      p_otp_hash: hashOtp(phoneHash, otp),
      p_expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    })
    if (error) return NextResponse.json({ error: 'Huduma ya kuweka nenosiri jipya haipatikani kwa sasa.' }, { status: 503 })
    if (issued !== true) return NextResponse.json({ message: genericMessage }, { status: 200 })

    const sent = await sendSpringTechOtp(
      phone.e164,
      `Lagobet: OTP yako ya kuweka nenosiri jipya ni ${otp}. Inaisha baada ya dakika 10. Usiishiriki na mtu mwingine.`,
      request.nextUrl.origin,
    )
    if (!sent) {
      await admin.from('lagobet_password_reset_challenges').update({ expires_at: new Date().toISOString() }).eq('phone_hash', phoneHash)
      return NextResponse.json({ error: 'SMS haikutumwa. Jaribu tena baadaye.' }, { status: 503 })
    }
    return NextResponse.json({ message: genericMessage }, { status: 200 })
  } catch {
    return NextResponse.json({ error: 'Huduma ya kuweka nenosiri jipya haipatikani kwa sasa.' }, { status: 503 })
  }
}
