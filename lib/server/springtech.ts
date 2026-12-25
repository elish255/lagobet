const SPRINGTECH_SEND_URL = 'https://sms.springtech.co.tz/api/v1/vendor/message/send'
const SPRINGTECH_SENDER_ID = 'SMART EARN'

export async function sendSpringTechSms(phone: string, message: string, origin: string) {
  const apiKey = process.env.SPRINGTECH_API_KEY
  const apiSecret = process.env.SPRINGTECH_API_SECRET
  if (!apiKey || !apiSecret) throw new Error('SpringTech credentials are not configured')

  const response = await fetch(SPRINGTECH_SEND_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      api_key: apiKey,
      api_secret: apiSecret,
    },
    body: JSON.stringify({
      senderId: SPRINGTECH_SENDER_ID,
      messageType: 'text',
      message,
      contacts: phone,
      deliveryReportUrl: new URL('/api/webhooks/springtech/delivery', origin).toString(),
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  })
  const result = await response.json().catch(() => null) as {
    success?: boolean
    error?: string
    data?: { validContacts?: number | string; invalidContacts?: number | string }
  } | null
  const validContacts = result?.data?.validContacts
  const invalidContacts = result?.data?.invalidContacts
  const validCount = validContacts == null ? undefined : Number(validContacts)
  const invalidCount = invalidContacts == null ? undefined : Number(invalidContacts)

  return response.ok
    && result?.success !== false
    && !result?.error
    && (validCount === undefined || (Number.isFinite(validCount) && validCount > 0))
    && (invalidCount === undefined || (Number.isFinite(invalidCount) && invalidCount === 0))
}
