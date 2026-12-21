import { createHmac } from 'node:crypto'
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

export function hashOtp(phoneHash: string, otp: string) {
  return createHmac('sha256', getHashSecret()).update(`${phoneHash}:${otp}`).digest('hex')
}
