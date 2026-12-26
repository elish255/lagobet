export const NORIPESA_API_BASE_URL = 'https://noripesa.com/api/v1'

export function getNoripesaHeaders(idempotencyKey?: string) {
  const apiKey = process.env.NORIPESA_API_KEY
  if (!apiKey) return null

  return {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  }
}
