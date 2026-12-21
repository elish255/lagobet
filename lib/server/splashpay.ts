export const SPLASHPAY_API_BASE_URL = 'https://api.splashpay.co.tz/api/v1'

export function getSplashPayHeaders(idempotencyKey?: string) {
  const apiKey = process.env.SPLASHPAY_KEY
  const apiSecret = process.env.SPLASHPAY_SECRET

  if (!apiKey || !apiSecret) return null

  return {
    'X-API-KEY': apiKey,
    'X-API-SECRET': apiSecret,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  }
}

export function getSplashPayNetwork(provider: string) {
  const networks: Record<string, string> = {
    Mpesa: 'MPESA',
    Airtel: 'AIRTEL_MONEY',
    Tigo: 'MIXX_BY_YAS',
    Halopesa: 'HALOPESA',
  }
  return networks[provider] ?? null
}
