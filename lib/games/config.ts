export const GAME_MIN_STAKE = 100
export const GAME_MAX_STAKE = 500000
export const MINES_MIN_COUNT = 1
export const MINES_MAX_COUNT = 24
export const MINES_GRID_SIZE = 25
export const DICE_MIN_TARGET = 2
export const DICE_MAX_TARGET = 98

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value)
}

const gameErrors = [
  { match: 'insufficient balance', error: 'Salio halitoshi. Weka pesa kwanza.', status: 409 },
  { match: 'game already active', error: 'Una mchezo wa Mines unaendelea. Maliza kwanza.', status: 409 },
  { match: 'game finished', error: 'Mchezo huu umeshaisha.', status: 409 },
  { match: 'tile already revealed', error: 'Kigae hiki kimeshafunguliwa.', status: 409 },
  { match: 'reveal a tile first', error: 'Fungua kigae kimoja kwanza kabla ya kutoa pesa.', status: 409 },
  { match: 'game not found', error: 'Mchezo haukupatikana.', status: 404 },
  { match: 'stake outside', error: 'Taarifa za dau si sahihi.', status: 400 },
  { match: 'invalid', error: 'Taarifa za mchezo si sahihi.', status: 400 },
] as const

export function mapGameRpcError(message: string): { error: string; status: number } {
  const text = message.toLowerCase()
  return gameErrors.find((entry) => text.includes(entry.match)) ?? { error: 'Imeshindikana. Jaribu tena.', status: 500 }
}
