export const AVIATOR_HOUSE_EDGE = 0.01
const MAX_CRASH_POINT = 1000
const GROWTH_PER_MS = 0.00006

export function drawCrashPoint(random: () => number = Math.random) {
  const roll = random()
  const point = (1 - AVIATOR_HOUSE_EDGE) / (1 - roll)
  return Math.min(MAX_CRASH_POINT, Math.max(1, Math.floor(point * 100) / 100))
}

export function multiplierAt(elapsedMs: number) {
  return Math.exp(GROWTH_PER_MS * Math.max(0, elapsedMs))
}
