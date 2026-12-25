import { createHash } from 'node:crypto'
import { unstable_cache } from 'next/cache'

const API_ROOT = 'https://v3.football.api-sports.io'
const API_CACHE_SECONDS = 12 * 60 * 60

export function getApiSportsKey() {
  return process.env.API_FOOTBALL_KEY || process.env.API_FOOTBALL
}

export async function fetchApi<T extends { errors?: Record<string, unknown> | string[] }>(path: string, revalidateSeconds = API_CACHE_SECONDS): Promise<T | null> {
  const key = getApiSportsKey()
  if (!key) return null
  const keyFingerprint = createHash('sha256').update(key).digest('hex')

  try {
    const getCachedResponse = unstable_cache(
      async () => {
        const response = await fetch(`${API_ROOT}${path}`, {
          headers: { 'x-apisports-key': key },
          cache: 'no-store',
          signal: AbortSignal.timeout(8_000),
        })
        if (!response.ok) throw new Error('API-Sports request failed')

        const data = (await response.json()) as T
        if (data.errors && Object.keys(data.errors).length > 0) throw new Error('API-Sports returned errors')
        return data
      },
      ['api-sports-football', keyFingerprint, path, String(revalidateSeconds)],
      { revalidate: revalidateSeconds, tags: ['football-feed'] },
    )
    return await getCachedResponse()
  } catch {
    return null
  }
}
