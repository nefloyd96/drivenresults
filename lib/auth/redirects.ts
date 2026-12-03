export const DEFAULT_SIGNED_IN_PATH = '/dashboard'

const AUTH_PATHS = ['/login', '/signup', '/logout', '/auth', '/forgot-password', '/reset-password']
export const RESET_PASSWORD_PATH = '/reset-password'
const INTERNAL_ORIGIN = 'http://internal.invalid'

/**
 * Only same-site paths are accepted, so a crafted `?next=` can't send people
 * to another domain after they log in.
 */
export function safeNextPath(value: unknown, fallback = DEFAULT_SIGNED_IN_PATH): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return fallback
  if (!value.startsWith('/') || value.startsWith('//')) return fallback
  if (/[\u0000-\u001f\\]/.test(value)) return fallback

  const parsed = new URL(value, INTERNAL_ORIGIN)
  if (parsed.origin !== INTERNAL_ORIGIN) return fallback
  if (AUTH_PATHS.some((path) => parsed.pathname === path || parsed.pathname.startsWith(`${path}/`))) {
    return fallback
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

/** In v0 previews, auth emails go through the v0 redirect proxy to reach the sandbox. */
export function authCallbackUrl(origin: string) {
  return process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${origin}/auth/callback`
}
