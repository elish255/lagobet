export const SETTLOPAY_API_BASE_URL = 'https://api.settlopay.co.tz/v1'
export const SETTLOPAY_API_VERSION = '2026-04-29'

export function getSettloPayHeaders(idempotencyKey?: string) {
  const apiKey = process.env.SETTLOPAY_SECRET_KEY
  if (!apiKey) return null

  return {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'Settlo-Version': SETTLOPAY_API_VERSION,
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  }
}

export type SettloPayment = {
  id?: string
  ref?: string
  state?: string
  merchant_reference?: string
  amount?: { value?: number | string; currency?: string }
}

export function isSettloPaymentId(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^pi_[A-Za-z0-9]+$/.test(value)
}

export async function createSettloPayment(input: {
  amount: number
  phone: string
  merchantReference: string
  description: string
  idempotencyKey: string
}) {
  const headers = getSettloPayHeaders(input.idempotencyKey)
  if (!headers) throw new Error('SettloPay is not configured')

  const response = await fetch(`${SETTLOPAY_API_BASE_URL}/payments`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      amount: { value: input.amount, currency: 'TZS' },
      method: 'mobile_money',
      method_data: { phone: `+255${input.phone.slice(1)}` },
      merchant_reference: input.merchantReference,
      description: input.description,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  })

  const payment = await response.json().catch(() => null) as SettloPayment | null
  return { response, payment }
}

export async function getSettloPayment(paymentId: string) {
  if (!isSettloPaymentId(paymentId)) throw new Error('Invalid SettloPay payment ID')
  const headers = getSettloPayHeaders()
  if (!headers) throw new Error('SettloPay is not configured')

  const response = await fetch(`${SETTLOPAY_API_BASE_URL}/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  const payment = await response.json().catch(() => null) as SettloPayment | null
  return { response, payment }
}
