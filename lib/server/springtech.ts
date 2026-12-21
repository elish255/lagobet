const SPRINGTECH_SEND_URL = 'https://sms.springtech.co.tz/api/v1/vendor/message/send'

export async function sendSpringTechOtp(phone: string, message: string, origin: string) {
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
      senderId: 'SMART EARN',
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
    data?: { validContacts?: number; invalidContacts?: number }
  } | null

  return response.ok && result?.success === true && result.data?.validContacts === 1 && (result.data.invalidContacts ?? 0) === 0
}
