export function isSameOriginJsonRequest(request: Request) {
  const origin = request.headers.get('origin')
  const contentType = request.headers.get('content-type')

  if (!origin || !contentType?.toLowerCase().startsWith('application/json')) return false

  try {
    const requestUrl = new URL(request.url)
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0].trim()
    const host = forwardedHost || request.headers.get('host') || requestUrl.host
    const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
    const protocol = forwardedProtocol ? `${forwardedProtocol.replace(/:$/, '')}:` : requestUrl.protocol
    const originUrl = new URL(origin)

    return originUrl.host.toLowerCase() === host.toLowerCase() && originUrl.protocol === protocol
  } catch {
    return false
  }
}
