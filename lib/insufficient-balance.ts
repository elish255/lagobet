export const INSUFFICIENT_BALANCE_EVENT = 'lagobet:insufficient-balance'

export type InsufficientBalanceDetail = { needed?: number; balance?: number | null }

export function showInsufficientBalance(detail: InsufficientBalanceDetail = {}) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<InsufficientBalanceDetail>(INSUFFICIENT_BALANCE_EVENT, { detail }))
}

export function isInsufficientBalanceMessage(message: unknown) {
  if (typeof message !== 'string') return false
  const text = message.toLowerCase()
  return text.includes('salio halitoshi') || text.includes('insufficient balance')
}
