import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { allowAdminSmsAttempt } from '@/lib/server/auth-security'
import { sendSpringTechSms } from '@/lib/server/springtech'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const maxMessageLength = 500

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  let body: { userIds?: unknown; message?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  const userIds = Array.isArray(body.userIds) ? [...new Set(body.userIds)] : []
  if (userIds.length !== 1 || !userIds.every((id) => typeof id === 'string' && uuidPattern.test(id))) {
    return NextResponse.json({ error: 'Chagua mtumiaji mmoja wa kutumiwa ujumbe.' }, { status: 400 })
  }
  if (userIds.includes(user.id)) return NextResponse.json({ error: 'Huwezi kujitumia ujumbe kupitia orodha hii.' }, { status: 400 })
  if (typeof body.message !== 'string') return NextResponse.json({ error: 'Andika ujumbe wa kutuma.' }, { status: 400 })
  const message = body.message.trim()
  if (message.length < 1 || message.length > maxMessageLength) {
    return NextResponse.json({ error: `Ujumbe uwe na herufi 1 hadi ${maxMessageLength}.` }, { status: 400 })
  }
  if (!process.env.SPRINGTECH_API_KEY || !process.env.SPRINGTECH_API_SECRET) {
    return NextResponse.json({ error: 'Huduma ya SMS haijasanidiwa kwa sasa.' }, { status: 503 })
  }
  try {
    if (!(await allowAdminSmsAttempt(user.id, AbortSignal.timeout(5_000)))) {
      return NextResponse.json({ error: 'Umetuma ujumbe mara nyingi. Subiri kabla ya kujaribu tena.' }, { status: 429 })
    }
  } catch {
    // Fixed event only: never log credentials, message text, phone or user IDs.
    console.warn('[admin-sms] rate_limit_unavailable')
    return NextResponse.json({ error: 'Imeshindikana kuhakiki kikomo cha SMS.' }, { status: 503 })
  }

  const [{ data: profiles, error: profileError }, { data: admins, error: adminLookupError }] = await Promise.all([
    admin.from('lagobet_profiles').select('user_id, phone').in('user_id', userIds),
    admin.from('lagobet_admins').select('user_id').in('user_id', userIds),
  ])
  if (profileError || adminLookupError) return NextResponse.json({ error: 'Imeshindikana kuhakiki wapokeaji.' }, { status: 503 })
  if (admins.length > 0) return NextResponse.json({ error: 'Orodha ina akaunti ya admin; iondoe kabla ya kutuma.' }, { status: 403 })
  const profileById = new Map(profiles.map((profile) => [profile.user_id, profile]))
  if (userIds.some((id) => !profileById.has(id))) {
    return NextResponse.json({ error: 'Baadhi ya akaunti hazijapatikana. Sasisha orodha na ujaribu tena.' }, { status: 400 })
  }

  let sent = 0
  const failedIds: string[] = []
  for (const id of userIds) {
    const phone = normalizeTanzaniaPhone(String(profileById.get(id)?.phone ?? ''))
    if (!phone) {
      failedIds.push(id)
      continue
    }
    try {
      const delivered = await sendSpringTechSms(phone.e164, message, request.nextUrl.origin)
      if (delivered) sent += 1
      else failedIds.push(id)
    } catch {
      failedIds.push(id)
    }
  }

  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    action: 'admin_sms_sent',
    details: { recipient_count: userIds.length, sent_count: sent, failed_count: failedIds.length, message_length: message.length },
  })
  if (auditError) return NextResponse.json({ error: 'Ujumbe umechakatwa lakini kumbukumbu ya admin haikuhifadhiwa.', sent, failed: failedIds }, { status: 503 })
  if (failedIds.length > 0) {
    return NextResponse.json({ error: `SMS ${sent} zimetumwa; ${failedIds.length} hazikutumwa.`, sent, failed: failedIds }, { status: 502 })
  }
  return NextResponse.json({ sent })
}
