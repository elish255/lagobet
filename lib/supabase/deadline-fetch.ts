export const DEFAULT_SUPABASE_REQUEST_DEADLINE_MS = 8_000

export function createDeadlineFetch(timeoutMs: number): typeof fetch {
  return (input, init) => {
    const requestSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined)
    const timeoutSignal = AbortSignal.timeout(timeoutMs)
    const signal = requestSignal
      ? AbortSignal.any([requestSignal, timeoutSignal])
      : timeoutSignal

    return fetch(input, { ...init, signal })
  }
}
