import 'server-only'
import { randomUUID } from 'node:crypto'
import { Redis } from '@upstash/redis'

// Shared by the manual action and scheduled requests across function instances.
// The lease outlives the function's 60s maximum duration. An abandoned run can
// be retried at the next five-minute tick without depending on process memory.
const LOCK_KEY = 'lagobet:planned-match-sync:lock'
const LOCK_SECONDS = 120
const RELEASE_LOCK = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`

export async function withPlannedMatchLock(operation: (signal: AbortSignal) => Promise<void>) {
  const url = process.env.KV_REST_API_URL
  const token = process.env.KV_REST_API_TOKEN
  if (!url || !token) throw new Error('Match sync lock is not configured')

  const signal = AbortSignal.timeout(45_000)
  const redis = new Redis({ url, token, signal, retry: false })
  const owner = randomUUID()
  const acquired = await redis.set(LOCK_KEY, owner, { nx: true, ex: LOCK_SECONDS })
  if (!acquired) return 'busy' as const

  try {
    signal.throwIfAborted()
    await operation(signal)
    return 'synced' as const
  } finally {
    try {
      // The operation signal may have expired; cleanup has its own short budget.
      const cleanup = new Redis({ url, token, signal: AbortSignal.timeout(750), retry: false })
      await cleanup.eval(RELEASE_LOCK, [LOCK_KEY], [owner])
    } catch {
      // Do not turn completed work into an error. The lease expires by itself.
      console.warn('[planned-match-sync] Lock cleanup unavailable')
    }
  }
}
