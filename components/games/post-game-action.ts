export async function postGameAction<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = (await response.json().catch(() => ({}))) as { error?: unknown }
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Imeshindikana. Jaribu tena.')
  return data as T
}
