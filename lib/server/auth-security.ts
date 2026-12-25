import { createHmac } from 'node:crypto'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { createAdminClient } from '@/lib/supabase/admin'

type AdminClient = ReturnType<typeof createAdminClient>

function getHashSecret() {
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('Auth hashing secret is not configured')
  return secret
}

export function hashAuthSubject(value: string) {
  return createHmac('sha256', getHashSecret()).update(value).digest('hex')
}

export function getRequestIp(request: Request) {
  return request.headers.get('x-vercel-ip-address')
    ?? request.headers.get('x-real-ip')
    ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? 'local-development'
}

export async function allowAuthAttempt(
  admin: AdminClient,
  scope: string,
  subject: string,
  limit: number,
  windowSeconds: number,
) {
  const { data, error } = await admin.rpc('lagobet_consume_rate_limit', {
    p_scope: scope,
    p_subject_hash: hashAuthSubject(subject),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  })
  if (error) throw new Error('Unable to check request rate limit')
  return data === true
}

export async function allowLoginAttempt(
  scope: 'login-ip' | 'login-phone',
  subject: string,
  limit: number,
  windowSeconds: number,
  signal: AbortSignal,
) {
  return allowRedisAttempt(scope, subject, limit, windowSeconds, signal)
}

// The database RPC's scope allowlist does not include admin SMS. Use the same
// shared Redis service as login, with a separate namespace and fixed SMS budget.
// Failure must still block dispatch; do not fall back to an in-memory limiter.
export async function allowAdminSmsAttempt(adminId: string, signal: AbortSignal) {
  return allowRedisAttempt('admin-sms-dispatch', `admin:${adminId}`, 12, 60 * 60, signal)
}

export async function allowAdminSmsBroadcastAttempt(adminId: string, signal: AbortSignal) {
  return allowRedisAttempt('admin-sms-broadcast', `admin:${adminId}`, 3, 24 * 60 * 60, signal)
}

async function allowRedisAttempt(
  scope: 'login-ip' | 'login-phone' | 'admin-sms-dispatch' | 'admin-sms-broadcast',
  subject: string,
  limit: number,
  windowSeconds: number,
  signal: AbortSignal,
) {
  const url = process.env.KV_REST_API_URL
  const token = process.env.KV_REST_API_TOKEN
  if (!url || !token) throw new Error('Rate limit Redis credentials are not configured')

  const limiter = new Ratelimit({
    redis: new Redis({ url, token, signal }),
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
    // Upstash defaults to allowing on timeout. SMS must fail closed instead.
    ...(scope.startsWith('admin-sms') ? { timeout: 0 } : {}),
    analytics: false,
    prefix: `lagobet:${scope}`,
  })
  const { success } = await limiter.limit(hashAuthSubject(subject))
  if (scope.startsWith('admin-sms') && signal.aborted) {
    throw new Error('SMS rate limit deadline exceeded')
  }
  return success
}

export function hashOtp(phoneHash: string, otp: string) {
  return createHmac('sha256', getHashSecret()).update(`${phoneHash}:${otp}`).digest('hex')
}
