import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'

type OddsMarket = { market_id: number; market_name: string; outcome: string; odds: number }

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user || !admin) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  let body: { eventId?: unknown; marketId?: unknown; enabled?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }

  if (typeof body.eventId !== 'string' || !uuidPattern.test(body.eventId)) {
    return NextResponse.json({ error: 'Mechi haijapatikana.' }, { status: 400 })
  }
  if (typeof body.marketId !== 'number' || !Number.isInteger(body.marketId) || body.marketId < 1 || body.marketId > 9999 || typeof body.enabled !== 'boolean') {
    return NextResponse.json({ error: 'Chaguo la soko si sahihi.' }, { status: 400 })
  }

  const now = new Date().toISOString()
  const { data: event, error: eventError } = await admin
    .from('lagobet_events')
    .select('id, home_team, away_team, odds_markets, disabled_market_ids')
    .eq('id', body.eventId)
    .eq('is_active', true)
    .eq('is_demo', false)
    .eq('status', 'open')
    .gt('starts_at', now)
    .maybeSingle()

  if (eventError) return NextResponse.json({ error: 'Imeshindikana kupakia mechi.' }, { status: 503 })
  if (!event) return NextResponse.json({ error: 'Mechi haipatikani tena kwa dau.' }, { status: 409 })

  const markets = Array.isArray(event.odds_markets) ? event.odds_markets as OddsMarket[] : []
  const market = markets.find((item) => Number(item.market_id) === body.marketId)
  if (!market) return NextResponse.json({ error: 'Soko hili halipo kwenye mechi hii.' }, { status: 404 })

  const disabledIds = new Set<number>(Array.isArray(event.disabled_market_ids) ? event.disabled_market_ids.map(Number).filter(Number.isInteger) : [])
  const wasEnabled = !disabledIds.has(body.marketId)
  if (wasEnabled === body.enabled) return NextResponse.json({ enabled: body.enabled, disabled_market_ids: [...disabledIds] })

  if (body.enabled) disabledIds.delete(body.marketId)
  else disabledIds.add(body.marketId)
  const nextDisabledIds = [...disabledIds].sort((left, right) => left - right)

  const { data: updatedEvent, error: updateError } = await admin
    .from('lagobet_events')
    .update({ disabled_market_ids: nextDisabledIds })
    .eq('id', event.id)
    .eq('is_active', true)
    .eq('status', 'open')
    .gt('starts_at', new Date().toISOString())
    .select('id')
    .maybeSingle()

  if (updateError) return NextResponse.json({ error: 'Hali ya soko haikubadilishwa.' }, { status: 503 })
  if (!updatedEvent) return NextResponse.json({ error: 'Mechi haipatikani tena kwa dau.' }, { status: 409 })

  const { error: auditError } = await admin.from('lagobet_admin_audit_log').insert({
    admin_id: user.id,
    reference_id: event.id,
    action: body.enabled ? 'event_market_enabled' : 'event_market_disabled',
    details: {
      home_team: event.home_team,
      away_team: event.away_team,
      market_id: market.market_id,
      market_name: market.market_name,
      enabled: body.enabled,
    },
  })
  if (auditError) return NextResponse.json({ error: 'Soko limesasishwa lakini kumbukumbu ya admin haikuhifadhiwa.' }, { status: 503 })

  return NextResponse.json({ enabled: body.enabled, disabled_market_ids: nextDisabledIds })
}
