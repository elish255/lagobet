import { NextResponse } from 'next/server'
import { buildEstimatedCorrectScoreMarkets } from '@/lib/server/odds-model'
import { createAdminClient } from '@/lib/supabase/admin'
import { isFullTimeCorrectScoreMarket, type OddsMarket } from '@/lib/markets'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_EVENTS = 30

type EventMarketsRow = {
  id: string
  home_team: string
  away_team: string
  status: string
  home_score: number | null
  away_score: number | null
  score_override_home: number | null
  score_override_away: number | null
  odds_markets: unknown
  disabled_market_ids: unknown
}

function isOddsMarket(value: unknown): value is OddsMarket {
  if (!value || typeof value !== 'object') return false
  const market = value as Record<string, unknown>
  return typeof market.market_id === 'number'
    && typeof market.market_name === 'string'
    && typeof market.outcome === 'string'
    && typeof market.odds === 'number'
    && Number.isFinite(market.odds)
}

function findResultOdds(markets: OddsMarket[], aliases: string[]) {
  return markets.find((market) => aliases.includes(market.outcome.trim().toLocaleLowerCase()))?.odds ?? null
}

function regenerateFullTimeCorrectScore(event: EventMarketsRow, markets: OddsMarket[]) {
  const resultMarkets = markets.filter((market) => market.market_id === 1)
  const estimated = buildEstimatedCorrectScoreMarkets(
    findResultOdds(resultMarkets, ['home', '1', event.home_team.trim().toLocaleLowerCase()]),
    findResultOdds(resultMarkets, ['draw', 'x', 'tie', 'sare']),
    findResultOdds(resultMarkets, ['away', '2', event.away_team.trim().toLocaleLowerCase()]),
    event.status === 'live' ? event.score_override_home ?? event.home_score ?? 0 : 0,
    event.status === 'live' ? event.score_override_away ?? event.away_score ?? 0 : 0,
  )
  if (estimated.length === 0) return null
  return [...markets.filter((market) => !isFullTimeCorrectScoreMarket(market)), ...estimated]
}

export async function GET(request: Request) {
  const ids = [...new Set((new URL(request.url).searchParams.get('ids') ?? '').split(',').map((id) => id.trim()).filter(Boolean))]
  if (ids.length === 0 || ids.length > MAX_EVENTS || !ids.every((id) => UUID_PATTERN.test(id))) {
    return NextResponse.json({ error: 'Mechi hazijatambulika.' }, { status: 400 })
  }

  const admin = createAdminClient({ requestDeadlineMs: 8_000 })
  const { data, error } = await admin
    .from('lagobet_events')
    .select('id, home_team, away_team, status, home_score, away_score, score_override_home, score_override_away, odds_markets, disabled_market_ids')
    .in('id', ids)
    .eq('is_active', true)
    .eq('is_demo', false)
    .in('status', ['open', 'live'])
  if (error) return NextResponse.json({ error: 'Masoko hayakupatikana. Jaribu tena.' }, { status: 502 })

  const marketsByEvent = await Promise.all(((data ?? []) as EventMarketsRow[]).map(async (event) => {
    const stored: unknown[] = Array.isArray(event.odds_markets) ? event.odds_markets : []
    const validMarkets = stored.filter(isOddsMarket).filter((market) => market.odds <= 250)
    const refreshed = regenerateFullTimeCorrectScore(event, validMarkets)
    const marketsToSave = refreshed ?? validMarkets
    let activeMarkets = marketsToSave

    if (JSON.stringify(marketsToSave) !== JSON.stringify(stored)) {
      const { data: updatedRows, error: updateError } = await admin
        .from('lagobet_events')
        .update({ odds_markets: marketsToSave })
        .eq('id', event.id)
        .eq('is_active', true)
        .eq('is_demo', false)
        .in('status', ['open', 'live'])
        .select('id')
      if (!updateError && updatedRows?.some((row) => row.id === event.id)) activeMarkets = marketsToSave
      else console.error('[events/markets] Market odds cleanup was not persisted:', { eventId: event.id, errorCode: updateError?.code ?? 'no_matching_row' })
    }

    const disabled = new Set(Array.isArray(event.disabled_market_ids) ? event.disabled_market_ids : [])
    return [event.id, activeMarkets.filter((market) => !disabled.has(market.market_id))] as const
  }))
  const markets = Object.fromEntries(marketsByEvent)

  return NextResponse.json({ markets }, { headers: { 'Cache-Control': 'private, max-age=10' } })
}
