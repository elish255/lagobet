import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest } from '@/lib/server/request'
import { buildEstimatedCorrectScoreMarkets, buildModelMarkets } from '@/lib/server/odds-model'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return fail('Ombi batili.', 403)
  const { user, admin, isAdmin, error } = await getAdminContext()
  if (error || !admin) return fail('Huduma ya admin haipatikani.', 503)
  if (!user) return fail('Ingia kwanza.', 401)
  if (!isAdmin) return fail('Huna ruhusa.', 403)

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return fail('Taarifa si sahihi.', 400) }
  const home = typeof body.homeTeam === 'string' ? body.homeTeam.trim() : ''
  const away = typeof body.awayTeam === 'string' ? body.awayTeam.trim() : ''
  const competition = typeof body.competition === 'string' ? body.competition.trim() : ''
  const startsAt = typeof body.startsAt === 'string' ? new Date(body.startsAt) : new Date('')
  const oddsInput = body.odds && typeof body.odds === 'object' ? body.odds as Record<string, unknown> : {}
  const plannedHomeScore = body.plannedHomeScore ?? null
  const plannedAwayScore = body.plannedAwayScore ?? null
  const plannedHalftimeHomeScore = body.plannedHalftimeHomeScore ?? null
  const plannedHalftimeAwayScore = body.plannedHalftimeAwayScore ?? null
  const validPlannedScore = (value: unknown) => value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 20)
  const validOdd = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 1 && value <= 1000
  const manualOdds = [oddsInput.home, oddsInput.draw, oddsInput.away]
  if (!home || !away || home.length > 100 || away.length > 100 || home.toLowerCase() === away.toLowerCase() || !competition || competition.length > 120 || !Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
    return fail('Jaza ligi, timu zote na muda wa mechi ulio mbele.', 400)
  }
  if (!validPlannedScore(plannedHomeScore) || !validPlannedScore(plannedAwayScore) || ((plannedHomeScore === null) !== (plannedAwayScore === null))) {
    return fail('Weka mabao yote mawili ya matokeo ya mwisho (0–20), au acha sehemu zote wazi.', 400)
  }
  if (!validPlannedScore(plannedHalftimeHomeScore) || !validPlannedScore(plannedHalftimeAwayScore) || ((plannedHalftimeHomeScore === null) !== (plannedHalftimeAwayScore === null))) {
    return fail('Weka mabao ya nyumbani na ugenini ya kipindi cha kwanza, au acha sehemu zote wazi.', 400)
  }
  if (plannedHalftimeHomeScore !== null && plannedHalftimeAwayScore !== null && (plannedHomeScore === null || plannedAwayScore === null || plannedHalftimeHomeScore > plannedHomeScore || plannedHalftimeAwayScore > plannedAwayScore)) {
    return fail('Mabao ya kipindi cha kwanza hayawezi kuzidi matokeo ya mwisho.', 400)
  }

  let homeOdd = 2.26, drawOdd = 3.48, awayOdd = 2.94
  let homeXg = 1.4, awayXg = 1.1
  if (body.oddsMode === 'manual') {
    if (!manualOdds.every(validOdd)) return fail('Odds za 1X2 lazima ziwe zaidi ya 1.00 na zisizidi 1000.', 400)
    ;[homeOdd, drawOdd, awayOdd] = manualOdds as number[]
  } else {
    const profile = body.oddsProfile
    if (profile === 'home') { homeOdd = 1.72; drawOdd = 3.7; awayOdd = 4.8; homeXg = 1.9; awayXg = 0.9 }
    else if (profile === 'away') { homeOdd = 4.8; drawOdd = 3.7; awayOdd = 1.72; homeXg = 0.9; awayXg = 1.9 }
  }

  const markets = buildModelMarkets(homeXg, awayXg)
  const finalMarkets = markets.map((market) => {
    if (market.market_id === 1) {
      const odds = market.outcome === 'Home' ? homeOdd : market.outcome === 'Draw' ? drawOdd : market.outcome === 'Away' ? awayOdd : market.odds
      return { ...market, odds }
    }
    return market
  })
  if (body.oddsMode === 'manual') {
    const correctScores = buildEstimatedCorrectScoreMarkets(homeOdd, drawOdd, awayOdd)
    const withoutCorrectScores = finalMarkets.filter((market) => market.market_id !== 10)
    finalMarkets.splice(0, finalMarkets.length, ...withoutCorrectScores, ...correctScores)
  }

  const { data, error: insertError } = await admin.from('lagobet_events').insert({
    provider_event_id: `admin:${crypto.randomUUID()}`,
    sport: 'football',
    competition,
    home_team: home,
    away_team: away,
    starts_at: startsAt.toISOString(),
    planned_home_score: plannedHomeScore,
    planned_away_score: plannedAwayScore,
    planned_halftime_home_score: plannedHalftimeHomeScore,
    planned_halftime_away_score: plannedHalftimeAwayScore,
    status: 'open',
    is_active: true,
    is_demo: false,
    odds_home: homeOdd,
    odds_draw: drawOdd,
    odds_away: awayOdd,
    odds_markets: finalMarkets,
    disabled_market_ids: [],
  }).select('id').single()

  if (insertError || !data) return fail('Mechi haikuhifadhiwa. Hakiki schema ya lagobet_events na ujaribu tena.', 503)
  await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, reference_id: data.id, action: 'admin_match_created', details: { competition, home_team: home, away_team: away, starts_at: startsAt.toISOString(), planned_score: plannedHomeScore === null ? null : `${plannedHomeScore}-${plannedAwayScore}`, planned_halftime_score: plannedHalftimeHomeScore === null ? null : `${plannedHalftimeHomeScore}-${plannedHalftimeAwayScore}`, market_count: finalMarkets.length } })
  return NextResponse.json({ ok: true, eventId: data.id, marketCount: finalMarkets.length })
}
