import { createAdminClient } from '@/lib/supabase/admin'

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

export async function reconcilePendingSplashPayDeposits(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const { data: deposits, error } = await admin
    .from('lagobet_deposits')
    .select('id, amount_tzs, provider_uuid')
    .eq('user_id', userId)
    .eq('provider', 'splashpay')
    .eq('status', 'pending')
    .not('provider_uuid', 'is', null)
    .order('created_at', { ascending: false })
    .limit(5)

  if (error || !deposits?.length) return
  const headers = getSplashPayHeaders()
  if (!headers) return

  await Promise.all(deposits.map(async (deposit) => {
    if (!deposit.provider_uuid) return

    try {
      const response = await fetch(`${SPLASHPAY_API_BASE_URL}/payments/check-status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reference: deposit.provider_uuid }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5_000),
      })
      const result = await response.json().catch(() => null) as {
        status?: string
        data?: { reference?: string; status?: string; amount?: number | string; currency?: string }
      } | null
      const payment = result?.data
      const providerStatus = payment?.status?.toLowerCase()
      if (!response.ok || result?.status !== 'success' || !payment || !providerStatus) return
      if (payment.reference && payment.reference !== deposit.provider_uuid) return

      if (['failed', 'cancelled', 'canceled'].includes(providerStatus)) {
        await admin.from('lagobet_deposits')
          .update({ status: 'failed', updated_at: new Date().toISOString() })
          .eq('id', deposit.id)
          .eq('status', 'pending')
        return
      }

      if (!['success', 'successful', 'completed', 'paid'].includes(providerStatus)) return
      if (Number(payment.amount) !== Number(deposit.amount_tzs) || payment.currency !== 'TZS') return

      await admin.rpc('lagobet_confirm_deposit', {
        p_provider_uuid: deposit.provider_uuid,
        p_amount_tzs: Number(payment.amount),
        p_provider_status: providerStatus,
        p_provider_reference: payment.reference ?? deposit.provider_uuid,
      })
    } catch {
      return
    }
  }))
}
