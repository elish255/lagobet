export function matchShortId(eventId: string) {
  let hash = 2166136261
  for (let index = 0; index < eventId.length; index += 1) {
    hash ^= eventId.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return String(10000 + ((hash >>> 0) % 90000))
}
