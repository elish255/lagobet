import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { allowAdminSmsBroadcastAttempt } from '@/lib/server/auth-security'
import { sendSpringTechSms } from '@/lib/server/springtech'

export const maxDuration = 300

const maxMessageLength = 500
const maxRecipients = 5000
const pageSize = 1000
const sendConcurrency = 10
const confirmationPhrase = 'TUMA KWA WOTE'

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  let body: { message?: unknown; confirmation?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }
  if (body.confirmation !== confirmationPhrase) {
    return NextResponse.json({ error: `Andika "${confirmationPhrase}" kuthibitisha.` }, { status: 400 })
  }
  if (typeof body.message !== 'string') return NextResponse.json({ error: 'Andika ujumbe wa kutuma.' }, { status: 400 })
  const message = body.message.trim()
  if (message.length < 1 || message.length > maxMessageLength) {
    return NextResponse.json({ error: `Ujumbe uwe na herufi 1 hadi ${maxMessageLength}.` }, { status: 400 })
  }
  if (!process.env.SPRINGTECH_API_KEY || !process.env.SPRINGTECH_API_SECRET) {
    return NextResponse.json({ error: 'Huduma ya SMS haijasanidiwa kwa sasa.' }, { status: 503 })
  }
  try {
    if (!(await allowAdminSmsBroadcastAttempt(user.id, AbortSignal.timeout(5_000)))) {
      return NextResponse.json({ error: 'Umefikia kikomo cha SMS za wote kwa saa 24. Subiri kabla ya kutuma tena.' }, { status: 429 })
    }
  } catch {
    return NextResponse.json({ error: 'Imeshindikana kuhakiki kikomo cha SMS.' }, { status: 503 })
  }

  const { data: admins, error: adminLookupError } = await admin.from('lagobet_admins').select('user_id')
  if (adminLookupError) return NextResponse.json({ error: 'Imeshindikana kuhakiki wapokeaji.' }, { status: 503 })
  const excludedIds = new Set(admins.map((row) => row.user_id as string))

  const now = Date.now()
  for (let page = 1; ; page += 1) {
    const { data, error: listError } = await admin.auth.admin.listUsers({ page, perPage: pageSize })
    if (listError) return NextResponse.json({ error: 'Imeshindikana kuhakiki akaunti zilizosimamishwa.' }, { status: 503 })
    for (const authUser of data.users) {
      if (authUser.banned_until && new Date(authUser.banned_until).getTime() > now) excludedIds.add(authUser.id)
    }
    if (data.users.length < pageSize) break
  }

  const phones = new Set<string>()
  for (let from = 0; ; from += pageSize) {
    const { data: profiles, error: profileError } = await admin
      .from('lagobet_profiles')
      .select('user_id, phone')
      .eq('sms_opt_out', false)
      .order('created_at', { ascending: true })
      .range(from, from + pageSize - 1)
    if (profileError) return NextResponse.json({ error: 'Imeshindikana kupata namba za watumiaji.' }, { status: 503 })
    for (const profile of profiles) {
      if (excludedIds.has(profile.user_id)) continue
      const phone = normalizeTanzaniaPhone(String(profile.phone ?? ''))
      if (phone) phones.add(phone.e164)
    }
    if (profiles.length < pageSize) break
  }

  const recipients = [...phones]
  if (recipients.length === 0) return NextResponse.json({ error: 'Hakuna mtumiaji mwenye namba sahihi ya kutumiwa SMS.' }, { status: 400 })
  if (recipients.length > maxRecipients) {
    return NextResponse.json({ error: `Wapokeaji ${recipients.length} wamezidi kikomo cha ${maxRecipients} kwa ombi moja.` }, { status: 400 })
  }

  let sent = 0
  let failed = 0
  const origin = request.nextUrl.origin
  for (let index = 0; index < recipients.length; index += sendConcurrency) {
    const batch = recipients.slice(index, index + sendConcurrency)
    const results = await Promise.allSettled(batch.map((phone) => sendSpringTechSms(phone, message, origin)))
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value) sent += 1
      else failed += 1
    }
  }

  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    action: 'admin_sms_broadcast',
    details: { recipient_count: recipients.length, sent_count: sent, failed_count: failed, message_length: message.length },
  })
  if (auditError) return NextResponse.json({ error: 'SMS zimechakatwa lakini kumbukumbu ya admin haikuhifadhiwa.', sent, failed }, { status: 503 })
  if (failed > 0) return NextResponse.json({ error: `SMS ${sent} zimetumwa; ${failed} hazikutumwa.`, sent, failed }, { status: 502 })
  return NextResponse.json({ sent, failed })
}
