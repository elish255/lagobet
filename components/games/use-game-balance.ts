'use client'

import useSWR from 'swr'

type BalanceSnapshot = { balance?: string | number | null }

async function fetchBalance(url: string): Promise<BalanceSnapshot> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('balance unavailable')
  return response.json()
}

export function useGameBalance(signedIn: boolean) {
  const { data, mutate } = useSWR<BalanceSnapshot>(signedIn ? '/api/aviator/state' : null, fetchBalance, {
    revalidateOnFocus: false,
  })

  return {
    balance: Number(data?.balance ?? 0),
    refreshBalance: () => mutate(),
  }
}
