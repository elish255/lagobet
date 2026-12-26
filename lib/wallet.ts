export const MAX_ADMIN_WALLET_ADJUSTMENT_TZS = 10_000_000

export const walletFilters = ['all', 'money', 'bets', 'wins'] as const
export type WalletFilter = (typeof walletFilters)[number]

const kindLabels: Record<string, string> = {
  deposit_credit: 'Deposit',
  bet_debit: 'Dau limewekwa',
  win_credit: 'Ushindi',
  refund_credit: 'Dau limerejeshwa',
  withdrawal_debit: 'Utoaji wa fedha',
  admin_credit: 'Bonasi au marekebisho',
  aviator_bet_debit: 'Dau la Aviator',
  aviator_win_credit: 'Ushindi wa Aviator',
  aviator_refund_credit: 'Dau la Aviator limerejeshwa',
  mines_bet_debit: 'Dau la Mines',
  mines_win_credit: 'Ushindi wa Mines',
  dice_bet_debit: 'Dau la Dice',
  dice_win_credit: 'Ushindi wa Dice',
}

const filterKinds: Record<Exclude<WalletFilter, 'all'>, string[]> = {
  money: ['deposit_credit', 'withdrawal_debit', 'admin_credit'],
  bets: ['bet_debit', 'refund_credit', 'aviator_bet_debit', 'aviator_refund_credit', 'mines_bet_debit', 'dice_bet_debit'],
  wins: ['win_credit', 'aviator_win_credit', 'mines_win_credit', 'dice_win_credit'],
}

export function walletKindLabel(kind: string) {
  return kindLabels[kind] ?? kind.replaceAll('_', ' ')
}

export function matchesWalletFilter(kind: string, filter: WalletFilter) {
  return filter === 'all' || filterKinds[filter].includes(kind)
}

export const formatMoney = (value: number | string) => `TZS ${Number(value).toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
export const formatDate = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' })
