export function isSameOriginJsonRequest(request: Request) {
  const origin = request.headers.get('origin')
  const contentType = request.headers.get('content-type')

  if (!origin || !contentType?.toLowerCase().startsWith('application/json')) return false

  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}
