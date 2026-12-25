import { randomInt } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { allowAuthAttempt, getRequestIp } from '@/lib/server/auth-security'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const codePattern = /^[A-HJ-NP-Z2-9]{8}$/
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const UNIQUE_VIOLATION = '23505'

type SharedSelection = { event_id: string; market_id: number; outcome: string }

const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status })

function parseSelections(value: unknown): SharedSelection[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) return null
  const selections = value.map((item) => {
    const row = item as { event_id?: unknown; market_id?: unknown; outcome?: unknown }
    return {
      event_id: String(row.event_id ?? ''),
      market_id: Number(row.market_id),
      outcome: String(row.outcome ?? '').trim(),
    }
  })
  const valid = selections.every((selection) =>
    uuidPattern.test(selection.event_id)
    && Number.isInteger(selection.market_id)
    && selection.market_id >= 1
    && selection.market_id <= 9999
    && selection.outcome.length > 0
    && selection.outcome.length <= 120,
  )
  return valid ? selections : null
}

function generateCode() {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
}

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return jsonError('Ombi batili.', 403)

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return jsonError('Ingia kwanza ili kutengeneza booking code.', 401)

  let body: { selections?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Taarifa za mkeka si sahihi.', 400)
  }
  const selections = parseSelections(body.selections)
  if (!selections) return jsonError('Chaguo za mkeka si sahihi.', 400)

  const admin = createAdminClient()
  if (!(await allowAuthAttempt(admin, 'booking-create', `user:${user.id}`, 30, 60 * 60))) {
    return jsonError('Umetengeneza codes nyingi. Subiri kisha ujaribu tena.', 429)
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode()
    const { error } = await admin.from('lagobet_booking_codes').insert({ code, user_id: user.id, selections })
    if (!error) return NextResponse.json({ code }, { status: 201 })
    if (error.code !== UNIQUE_VIOLATION) return jsonError('Imeshindikana kutengeneza booking code. Jaribu tena.', 500)
  }
  return jsonError('Imeshindikana kutengeneza booking code. Jaribu tena.', 500)
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')?.trim().toUpperCase() ?? ''
  if (!codePattern.test(code)) return jsonError('Booking code si sahihi.', 400)

  const admin = createAdminClient()
  const ip = getRequestIp(request)
  if (!(await allowAuthAttempt(admin, 'booking-load', `ip:${ip}`, 120, 60 * 60))) {
    return jsonError('Umejaribu mara nyingi. Subiri kisha ujaribu tena.', 429)
  }

  const { data, error } = await admin
    .from('lagobet_booking_codes')
    .select('selections')
    .eq('code', code)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()
  if (error) return jsonError('Imeshindikana kupakia mkeka. Jaribu tena.', 500)
  if (data) return NextResponse.json({ selections: data.selections })

  const { data: adminSlip, error: adminSlipError } = await admin
    .from('lagobet_admin_slips')
    .select('selections')
    .eq('booking_code', code)
    .eq('is_active', true)
    .maybeSingle()
  if (adminSlipError) return jsonError('Imeshindikana kupakia mkeka. Jaribu tena.', 500)
  if (!adminSlip) return jsonError('Booking code haipo au imeisha muda wake.', 404)

  return NextResponse.json({ selections: adminSlip.selections })
}
