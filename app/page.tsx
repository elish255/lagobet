import LagobetApp from '@/components/lagobet-app'
import { getFootballEvents as getApiFootballEvents } from '@/lib/server/api-football'
import { footballMatchKey, getFootballEvents as getSportmonksEvents, getSportmonksLiveMatches, syncLiveMatchStates } from '@/lib/server/sportmonks'
import { getOddsApiEvents } from '@/lib/server/the-odds-api'
import { createClient } from '@/lib/supabase/server'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { liveScoreOverrideFields } from '@/lib/live-scores'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type EventSettingsRow = {
  id: string
  disabled_market_ids: number[] | null
  score_override_home: number | null
  score_override_away: number | null
  minute_override: number | null
}

export default async function Home() {
  const supabase = await createClient()
  const [{ data: authData }, apiFootballFeed, oddsFeed, sportmonksLiveMatches] = await Promise.all([
    supabase.auth.getUser(),
    getApiFootballEvents(),
    getOddsApiEvents(),
    getSportmonksLiveMatches(),
  ])
  const hasApiFootballOdds = apiFootballFeed.events.some((event) => event.odds_markets.length > 0)
  const primaryFootballFeed = hasApiFootballOdds ? apiFootballFeed : await getSportmonksEvents()
  const hasPrimaryFootballEvents = primaryFootballFeed.events.length > 0
  const oddsFootballEvents = oddsFeed.events.filter((event) => event.sport === 'football')
  const isSameFootballMatch = (left: { home_team: string; away_team: string }, right: { home_team: string; away_team: string }) =>
    left.home_team.toLowerCase() === right.home_team.toLowerCase() && left.away_team.toLowerCase() === right.away_team.toLowerCase()
  const liveOddsFootballEvents = oddsFootballEvents.filter((event) =>
    event.status === 'live' && !primaryFootballFeed.events.some((primary) => isSameFootballMatch(primary, event)),
  )
  const footballFeed = hasPrimaryFootballEvents
    ? { events: [...primaryFootballFeed.events, ...liveOddsFootballEvents], status: primaryFootballFeed.status }
    : { events: oddsFootballEvents, status: oddsFeed.statuses.football }

  const footballEvents = footballFeed.events.map((event) => {
    if (event.status !== 'live') return event
    const liveState = sportmonksLiveMatches.get(footballMatchKey(event.home_team, event.away_team))
    if (!liveState) return event
    return {
      ...event,
      minute: event.minute ?? liveState.minute,
      home_score: liveState.home_score,
      away_score: liveState.away_score,
    }
  })
  after(() => syncLiveMatchStates(sportmonksLiveMatches))

  const feedEvents = [...oddsFeed.events.filter((event) => event.sport !== 'football'), ...footballEvents]
  const storedEventIds = feedEvents.map((event) => event.id).filter((id) => UUID_PATTERN.test(id))
  const user = authData.user
  const admin = createAdminClient()
  const [
    { data: marketSettings, error: marketSettingsError },
    { data: adminMembership },
    { data: publishedSlipRow },
    { data: wallet },
  ] = await Promise.all([
    storedEventIds.length
      ? admin.from('lagobet_events').select('id, disabled_market_ids, score_override_home, score_override_away, minute_override').in('id', storedEventIds)
      : Promise.resolve({ data: [] as EventSettingsRow[], error: null }),
    user
      ? admin.from('lagobet_admins').select('user_id').eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    admin
      .from('lagobet_admin_slips')
      .select('selections, result')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    user
      ? supabase.from('lagobet_wallets').select('balance_tzs').eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const settingsByEvent = new Map((marketSettings ?? []).map((row) => [row.id, row]))
  const events = feedEvents.map((event) => {
    const settings = settingsByEvent.get(event.id)
    return {
      ...event,
      ...(event.status === 'live' ? liveScoreOverrideFields(settings) : {}),
      disabled_market_ids: marketSettingsError
        ? (event.odds_markets ?? []).map((market) => market.market_id)
        : settings?.disabled_market_ids ?? [],
    }
  })
  const feedStatuses = {
    ...oddsFeed.statuses,
    football: footballFeed.status,
  }

  const isAdmin = Boolean(adminMembership)
  const walletBalance = wallet ? Number(wallet.balance_tzs) : null
  const publishedSlip = (publishedSlipRow?.selections ?? null) as { event_id: string; market_id: number; outcome: string }[] | null
  const publishedSlipResult = (publishedSlipRow?.result ?? 'pending') as 'pending' | 'won' | 'lost'

  return (
    <LagobetApp
      events={events}
      feedStatuses={feedStatuses}
      user={user ? { id: user.id, phone: user.phone ?? '' } : null}
      walletBalance={walletBalance}
      isAdmin={isAdmin}
      publishedSlip={publishedSlip}
      publishedSlipResult={publishedSlipResult}
    />
  )
}
