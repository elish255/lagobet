export const REUSE_SLIP_EVENT = 'lagobet:reuse-slip'
const PENDING_REUSE_KEY = 'lagobet:pending-reuse-slip'

export type ReuseSelection = { event_id: string; market_id: number; outcome: string }

function isReuseSelection(value: unknown): value is ReuseSelection {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return typeof item.event_id === 'string' && Number.isInteger(item.market_id) && typeof item.outcome === 'string'
}

export function requestSlipReuse(selections: ReuseSelection[]) {
  window.sessionStorage.setItem(PENDING_REUSE_KEY, JSON.stringify(selections))
  window.dispatchEvent(new Event(REUSE_SLIP_EVENT))
}

export function takePendingSlipReuse(): ReuseSelection[] | null {
  const stored = window.sessionStorage.getItem(PENDING_REUSE_KEY)
  if (!stored) return null
  window.sessionStorage.removeItem(PENDING_REUSE_KEY)
  try {
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return null
    const selections = parsed.filter(isReuseSelection).slice(0, 20)
    return selections.length > 0 ? selections : null
  } catch {
    return null
  }
}
