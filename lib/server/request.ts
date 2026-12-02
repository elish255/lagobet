export function isSameOriginJsonRequest(request: Request) {
  const contentType = request.headers.get('content-type')
  if (!contentType?.toLowerCase().startsWith('application/json')) return false
  return isSameOriginRequest(request)
}

export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false

  try {
    const requestUrl = new URL(request.url)
    const hosts = [
      request.headers.get('x-forwarded-host')?.split(',')[0].trim(),
      request.headers.get('host'),
      requestUrl.host,
    ].filter((host): host is string => Boolean(host)).map((host) => host.toLowerCase())
    const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
    const originUrl = new URL(origin)
    const hostMatches = hosts.includes(originUrl.host.toLowerCase())
    const protocolMatches = originUrl.protocol === 'https:' || originUrl.protocol === requestUrl.protocol || Boolean(
      forwardedProtocol && originUrl.protocol === `${forwardedProtocol.replace(/:$/, '')}:`,
    )

    return hostMatches && protocolMatches
  } catch {
    return false
  }
}
