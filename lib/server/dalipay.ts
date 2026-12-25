export const DALI_PAY_API_BASE_URL = 'https://app.dalipay.co.tz/api/v1'
export const DALI_PAY_COLLECTIONS_URL = `${DALI_PAY_API_BASE_URL}/collections`
export const DALI_PAY_DISBURSEMENTS_URL = `${DALI_PAY_API_BASE_URL}/disbursements`

export const DALI_PAY_PROVIDERS = ['Tigo', 'Airtel', 'Halopesa', 'Azampesa', 'Mpesa'] as const
export type DaliPayProvider = (typeof DALI_PAY_PROVIDERS)[number]

export function getDaliPayHeaders() {
  const publicKey = process.env.DALIPAY_PUBLIC_KEY ?? process.env.DALI_PAY_PUBLIC_KEY
  const secretKey = process.env.DALIPAY_SECRET_KEY ?? process.env.DALI_PAY_SECRET_KEY

  if (!publicKey || !secretKey) return null

  return {
    'X-Public-Key': publicKey,
    'X-Secret-Key': secretKey,
    'Content-Type': 'application/json',
  }
}
