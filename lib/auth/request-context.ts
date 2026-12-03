import 'server-only'
import { headers } from 'next/headers'
import { isIP } from 'node:net'

function decodeHeader(value: string | null) {
  if (!value) return null
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export async function getRequestContext() {
  const requestHeaders = await headers()
  const forwardedFor = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ipCandidate = forwardedFor || requestHeaders.get('x-real-ip')?.trim() || null
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
  const protocol =
    requestHeaders.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https')

  return {
    ip: ipCandidate && isIP(ipCandidate) ? ipCandidate : null,
    userAgent: requestHeaders.get('user-agent')?.slice(0, 1000) ?? null,
    country: requestHeaders.get('x-vercel-ip-country')?.slice(0, 80) ?? null,
    city: decodeHeader(requestHeaders.get('x-vercel-ip-city'))?.slice(0, 120) ?? null,
    origin: requestHeaders.get('origin') ?? (host ? `${protocol}://${host}` : ''),
  }
}
