import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

const MAX_GOALS = 99
const MAX_MINUTE = 130
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function wholeNumber(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  let body: { eventId?: unknown; clear?: unknown; homeScore?: unknown; awayScore?: unknown; minute?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }

  if (typeof body.eventId !== 'string' || !uuidPattern.test(body.eventId)) {
    return NextResponse.json({ error: 'Mechi haijapatikana.' }, { status: 400 })
  }

  const clear = body.clear === true
  const homeScore = wholeNumber(body.homeScore, MAX_GOALS)
  const awayScore = wholeNumber(body.awayScore, MAX_GOALS)
  const minute = body.minute == null ? null : wholeNumber(body.minute, MAX_MINUTE)
  if (!clear && (homeScore === null || awayScore === null || (body.minute != null && minute === null))) {
    return NextResponse.json({ error: `Goli lazima liwe namba kamili kati ya 0 na ${MAX_GOALS}, dakika kati ya 0 na ${MAX_MINUTE}.` }, { status: 400 })
  }

  const { data: event, error: eventError } = await admin
    .from('lagobet_events')
    .select('id, home_team, away_team')
    .eq('id', body.eventId)
    .eq('is_active', true)
    .eq('is_demo', false)
    .eq('status', 'live')
    .maybeSingle()

  if (eventError) return NextResponse.json({ error: 'Imeshindikana kupakia mechi.' }, { status: 503 })
  if (!event) return NextResponse.json({ error: 'Mechi hii si ya live kwa sasa.' }, { status: 409 })

  const overrideChanges = clear
    ? { score_override_home: null, score_override_away: null, minute_override: null }
    : { score_override_home: homeScore, score_override_away: awayScore, minute_override: minute }

  const { error: updateError } = await admin
    .from('lagobet_events')
    .update(overrideChanges)
    .eq('id', event.id)
    .eq('status', 'live')

  if (updateError) return NextResponse.json({ error: 'Score haikuhifadhiwa.' }, { status: 503 })

  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    reference_id: event.id,
    action: clear ? 'live_score_cleared' : 'live_score_override',
    details: {
      home_team: event.home_team,
      away_team: event.away_team,
      home_score: clear ? null : homeScore,
      away_score: clear ? null : awayScore,
      minute: clear ? null : minute,
    },
  })
  if (auditError) return NextResponse.json({ error: 'Score imehifadhiwa lakini kumbukumbu ya admin haikuhifadhiwa.' }, { status: 503 })

  return NextResponse.json({ ok: true, cleared: clear })
}
