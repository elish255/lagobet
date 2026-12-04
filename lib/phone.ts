export type TanzaniaPhone = { local: string; e164: string }

export function normalizeTanzaniaPhone(input: string): TanzaniaPhone | null {
  const digits = input.replace(/\D/g, '')
  const local = digits.startsWith('255') ? `0${digits.slice(3)}` : digits.length === 9 ? `0${digits}` : digits
  if (!/^0[67]\d{8}$/.test(local)) return null
  return { local, e164: `+255${local.slice(1)}` }
}
