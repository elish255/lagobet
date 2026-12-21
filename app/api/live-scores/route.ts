import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadFeedLiveEvents } from '@/lib/server/home-data'
import { hasLiveScoreOverride, type LiveScoreOverrideColumns, type LiveScoreRow, type LiveScoresResponse } from '@/lib/live-scores'

export const dynamic = 'force-dynamic'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const IDS_PER_QUERY = 150

type OverrideRow = LiveScoreOverrideColumns & { id: string }

// Lists the live matches users actually see in the feed, with any admin score override applied.
export async function GET() {
  let feedLive: Awaited<ReturnType<typeof loadFeedLiveEvents>>
  try {
    feedLive = await loadFeedLiveEvents()
  } catch {
    return NextResponse.json({ error: 'Imeshindikana kupakia mechi za live.' }, { status: 503 })
  }

  const storedIds = feedLive.map((event) => event.id).filter((id) => UUID_PATTERN.test(id))
  const admin = createAdminClient()
  const overrides = new Map<string, OverrideRow>()
  for (let index = 0; index < storedIds.length; index += IDS_PER_QUERY) {
    const { data, error } = await admin
      .from('lagobet_events')
      .select('id, score_override_home, score_override_away, minute_override')
      .in('id', storedIds.slice(index, index + IDS_PER_QUERY))
    if (error) return NextResponse.json({ error: 'Imeshindikana kupakia mechi za live.' }, { status: 503 })
    for (const row of (data ?? []) as OverrideRow[]) overrides.set(row.id, row)
  }

  const events: LiveScoreRow[] = feedLive
    .filter((event) => UUID_PATTERN.test(event.id))
    .map((event) => {
      const override = overrides.get(event.id)
      const hasOverride = hasLiveScoreOverride(override)
      return {
        id: event.id,
        home_team: event.home_team,
        away_team: event.away_team,
        competition: event.competition,
        home_score: hasOverride ? override.score_override_home : event.home_score,
        away_score: hasOverride ? override.score_override_away : event.away_score,
        minute: hasOverride ? (override.minute_override ?? event.minute) : event.minute,
        has_override: hasOverride,
      }
    })

  const body: LiveScoresResponse = { events }
  return NextResponse.json(body)
}
