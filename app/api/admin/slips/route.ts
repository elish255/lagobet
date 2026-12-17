import { randomInt } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

type SlipSelection = { event_id: string; market_id: number; outcome: string }
type OddsMarket = { market_id: number; market_name: string; outcome: string; odds: number }

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const UNIQUE_VIOLATION = '23505'

function generateCode() {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
}

const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status })

function parseSelections(value: unknown): SlipSelection[] | null {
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

async function requireAdmin(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return { response: jsonError('Ombi batili.', 403) }
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return { response: jsonError('Huduma ya admin haipatikani.', 503) }
  if (!user || !admin) return { response: jsonError('Ingia kwanza.', 401) }
  if (!isAdmin) return { response: jsonError('Huna ruhusa ya kufanya hatua hii.', 403) }
  return { user, admin }
}

export async function POST(request: NextRequest) {
  const context = await requireAdmin(request)
  if ('response' in context) return context.response
  const { user, admin } = context

  let body: { selections?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Taarifa za mkeka si sahihi.', 400)
  }
  const selections = parseSelections(body.selections)
  if (!selections) return jsonError('Chaguo za mkeka si sahihi.', 400)

  const eventIds = [...new Set(selections.map((selection) => selection.event_id))]
  const { data: events, error: eventsError } = await admin
    .from('lagobet_events')
    .select('id, odds_markets, disabled_market_ids')
    .in('id', eventIds)
    .eq('is_active', true)
    .eq('is_demo', false)
    .eq('status', 'open')
    .gt('starts_at', new Date().toISOString())
  if (eventsError) return jsonError('Imeshindikana kuthibitisha mechi.', 503)

  const eventsById = new Map((events ?? []).map((event) => [event.id, event]))
  const everySelectionAvailable = selections.every((selection) => {
    const event = eventsById.get(selection.event_id)
    if (!event) return false
    const disabledMarketIds = new Set<number>((event.disabled_market_ids ?? []).map(Number))
    if (disabledMarketIds.has(selection.market_id)) return false
    const markets = Array.isArray(event.odds_markets) ? event.odds_markets as OddsMarket[] : []
    return markets.some((market) => Number(market.market_id) === selection.market_id && market.outcome === selection.outcome)
  })
  if (!everySelectionAvailable) return jsonError('Baadhi ya mechi hazipatikani tena au soko halipo.', 409)

  const { error: deactivateError } = await admin
    .from('lagobet_admin_slips')
    .update({ is_active: false })
    .eq('is_active', true)
  if (deactivateError) return jsonError('Imeshindikana kuchapisha mkeka.', 503)

  let slip: { id: string; booking_code: string } | null = null
  for (let attempt = 0; attempt < 5; attempt++) {
    const bookingCode = generateCode()
    const [{ data: existingSlip, error: slipLookupError }, { data: existingBooking, error: bookingLookupError }] = await Promise.all([
      admin.from('lagobet_admin_slips').select('id').eq('booking_code', bookingCode).maybeSingle(),
      admin.from('lagobet_booking_codes').select('code').eq('code', bookingCode).maybeSingle(),
    ])
    if (slipLookupError || bookingLookupError) return jsonError('Imeshindikana kutengeneza booking code.', 503)
    if (existingSlip || existingBooking) continue

    const { data, error: insertError } = await admin
      .from('lagobet_admin_slips')
      .insert({ selections, created_by: user.id, booking_code: bookingCode })
      .select('id, booking_code')
      .single()
    if (!insertError) {
      slip = data
      break
    }
    if (insertError.code !== UNIQUE_VIOLATION) return jsonError('Imeshindikana kuchapisha mkeka.', 503)
  }
  if (!slip) return jsonError('Imeshindikana kutengeneza booking code. Jaribu tena.', 503)

  await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    reference_id: slip.id,
    action: 'slip_published',
    details: { selections_count: selections.length },
  })

  return NextResponse.json({ id: slip.id, code: slip.booking_code }, { status: 201 })
}

export async function DELETE(request: NextRequest) {
  const context = await requireAdmin(request)
  if ('response' in context) return context.response
  const { user, admin } = context

  const { error: unpublishError } = await admin
    .from('lagobet_admin_slips')
    .update({ is_active: false })
    .eq('is_active', true)
  if (unpublishError) return jsonError('Imeshindikana kuondoa mkeka.', 503)

  await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    action: 'slip_unpublished',
    details: {},
  })

  return NextResponse.json({ ok: true })
}

export async function PATCH(request: NextRequest) {
  const context = await requireAdmin(request)
  if ('response' in context) return context.response
  const { user, admin } = context

  let body: { result?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonError('Taarifa za matokeo si sahihi.', 400)
  }
  const result = body.result
  if (result !== 'pending' && result !== 'won' && result !== 'lost') {
    return jsonError('Matokeo ya mkeka si sahihi.', 400)
  }

  const { data: slip, error: updateError } = await admin
    .from('lagobet_admin_slips')
    .update({ result, result_updated_at: new Date().toISOString() })
    .eq('is_active', true)
    .select('id')
    .maybeSingle()
  if (updateError) return jsonError('Imeshindikana kubadili matokeo.', 503)
  if (!slip) return jsonError('Hakuna mkeka uliochapishwa.', 404)

  await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    reference_id: slip.id,
    action: 'slip_result_updated',
    details: { result },
  })

  return NextResponse.json({ ok: true, result })
}
