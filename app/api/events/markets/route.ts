import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import type { OddsMarket } from '@/lib/markets'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_EVENTS = 30

function isOddsMarket(value: unknown): value is OddsMarket {
  if (!value || typeof value !== 'object') return false
  const market = value as Record<string, unknown>
  return typeof market.market_id === 'number'
    && typeof market.market_name === 'string'
    && typeof market.outcome === 'string'
    && typeof market.odds === 'number'
    && Number.isFinite(market.odds)
}

export async function GET(request: Request) {
  const ids = [...new Set((new URL(request.url).searchParams.get('ids') ?? '').split(',').map((id) => id.trim()).filter(Boolean))]
  if (ids.length === 0 || ids.length > MAX_EVENTS || !ids.every((id) => UUID_PATTERN.test(id))) {
    return NextResponse.json({ error: 'Mechi hazijatambulika.' }, { status: 400 })
  }

  const admin = createAdminClient({ requestDeadlineMs: 8_000 })
  const { data, error } = await admin
    .from('lagobet_events')
    .select('id, odds_markets, disabled_market_ids')
    .in('id', ids)
    .eq('is_active', true)
    .eq('is_demo', false)
    .in('status', ['open', 'live'])
  if (error) return NextResponse.json({ error: 'Masoko hayakupatikana. Jaribu tena.' }, { status: 502 })

  const markets: Record<string, OddsMarket[]> = {}
  for (const event of data ?? []) {
    const disabled = new Set(Array.isArray(event.disabled_market_ids) ? event.disabled_market_ids : [])
    const stored: unknown[] = Array.isArray(event.odds_markets) ? event.odds_markets : []
    markets[event.id] = stored.filter(isOddsMarket).filter((market) => !disabled.has(market.market_id))
  }

  return NextResponse.json({ markets }, { headers: { 'Cache-Control': 'private, max-age=10' } })
}
