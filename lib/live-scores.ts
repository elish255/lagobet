export const LIVE_SCORE_POLL_MS = 15_000

export type LiveScoreOverrideColumns = {
  score_override_home: number | null
  score_override_away: number | null
  minute_override: number | null
}

export type LiveScoreRow = {
  id: string
  home_team: string
  away_team: string
  competition: string
  home_score: number | null
  away_score: number | null
  minute: number | null
  has_override: boolean
}

export type LiveScoresResponse = { events: LiveScoreRow[] }

type OverrideScores = { score_override_home: number; score_override_away: number }

export function hasLiveScoreOverride<T extends LiveScoreOverrideColumns>(columns: T | undefined): columns is T & OverrideScores {
  return columns?.score_override_home != null && columns.score_override_away != null
}

export function liveScoreOverrideFields(columns: LiveScoreOverrideColumns | undefined) {
  if (!hasLiveScoreOverride(columns)) return {}
  return {
    home_score: columns.score_override_home,
    away_score: columns.score_override_away,
    ...(columns.minute_override != null ? { minute: columns.minute_override } : {}),
  }
}

type LiveScoreTarget = {
  id: string
  status: 'open' | 'live'
  home_score?: number | null
  away_score?: number | null
  minute?: number | null
}

export function applyLiveScoreOverrides<T extends LiveScoreTarget>(events: T[], live: LiveScoresResponse | undefined): T[] {
  const liveScores = new Map((live?.events ?? []).map((row) => [row.id, row]))
  if (liveScores.size === 0) return events
  return events.map((event) => {
    const liveScore = liveScores.get(event.id)
    if (!liveScore || event.status !== 'live') return event
    return {
      ...event,
      ...(liveScore.has_override ? { home_score: liveScore.home_score, away_score: liveScore.away_score } : {}),
      minute: liveScore.minute,
    }
  })
}
