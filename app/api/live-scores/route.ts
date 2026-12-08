import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasLiveScoreOverride, type LiveScoreOverrideColumns, type LiveScoreRow, type LiveScoresResponse } from '@/lib/live-scores'

export const dynamic = 'force-dynamic'

type LiveEventRow = LiveScoreOverrideColumns & {
  id: string
  home_team: string
  away_team: string
  competition: string
  home_score: number | null
  away_score: number | null
  minute: number | null
}

export async function GET() {
  const { data, error } = await createAdminClient()
    .from('lagobet_events')
    .select('id, home_team, away_team, competition, home_score, away_score, minute, score_override_home, score_override_away, minute_override')
    .eq('status', 'live')
    .eq('is_active', true)
    .eq('is_demo', false)
    .order('starts_at', { ascending: true })

  if (error) return NextResponse.json({ error: 'Imeshindikana kupakia mechi za live.' }, { status: 503 })

  const events: LiveScoreRow[] = ((data ?? []) as LiveEventRow[]).map((row) => {
    const hasOverride = hasLiveScoreOverride(row)
    return {
      id: row.id,
      home_team: row.home_team,
      away_team: row.away_team,
      competition: row.competition,
      home_score: hasOverride ? row.score_override_home : row.home_score,
      away_score: hasOverride ? row.score_override_away : row.away_score,
      minute: hasOverride ? (row.minute_override ?? row.minute) : row.minute,
      has_override: hasOverride,
    }
  })

  const body: LiveScoresResponse = { events }
  return NextResponse.json(body)
}
