'use client'

import useSWR from 'swr'
import { LIVE_SCORE_POLL_MS, type LiveScoresResponse } from '@/lib/live-scores'

async function fetchLiveScores(url: string): Promise<LiveScoresResponse> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Live scores unavailable')
  return response.json() as Promise<LiveScoresResponse>
}

export function useLiveScores(enabled: boolean) {
  return useSWR<LiveScoresResponse>(enabled ? '/api/live-scores' : null, fetchLiveScores, {
    refreshInterval: enabled ? LIVE_SCORE_POLL_MS : 0,
    revalidateOnFocus: true,
  })
}
