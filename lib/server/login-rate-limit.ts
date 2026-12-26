import 'server-only'
import { randomUUID } from 'node:crypto'
import { Redis } from '@upstash/redis'
import { hashAuthSubject } from '@/lib/server/auth-security'

// Reserve both budgets atomically, including in-flight password checks. Only
// invalid credentials keep the reservation; success and outages release it.
// Redis time avoids clock skew across function regions. No raw phone/IP is stored.
const reserveScript = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local window = 900000
local limits = {10, 5}
local retry = 0
for i, key in ipairs(KEYS) do
  redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
  if redis.call('ZCARD', key) >= limits[i] then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    retry = math.max(retry, math.ceil((tonumber(oldest[2]) + window - now) / 1000))
  end
end
if retry > 0 then return retry end
for _, key in ipairs(KEYS) do
  redis.call('ZADD', key, now, ARGV[1])
  redis.call('PEXPIRE', key, window)
end
return 0
`

const releaseScript = `
for _, key in ipairs(KEYS) do
  redis.call('ZREM', key, ARGV[1])
end
return 1
`

export async function reserveLoginAttempt(ip: string, phone: string, signal: AbortSignal) {
  const url = process.env.KV_REST_API_URL
  const token = process.env.KV_REST_API_TOKEN
  if (!url || !token) throw new Error('Rate limit Redis credentials are not configured')

  const keys = [
    `lagobet:login-attempts:ip:${hashAuthSubject(`ip:${ip}`)}`,
    `lagobet:login-attempts:phone:${hashAuthSubject(`phone:${phone}`)}`,
  ]
  const id = randomUUID()
  const redis = new Redis({ url, token, signal, retry: false })
  const retryAfter = await redis.eval<number>(reserveScript, keys, [id])
  if (signal.aborted) throw new Error('Login rate limit deadline exceeded')
  if (retryAfter > 0) return { allowed: false as const, retryAfter }

  return {
    allowed: true as const,
    async release() {
      // Cleanup must still work after the password request's deadline aborts.
      const cleanup = new Redis({ url, token, signal: AbortSignal.timeout(750), retry: false })
      await cleanup.eval(releaseScript, keys, [id])
    },
  }
}
