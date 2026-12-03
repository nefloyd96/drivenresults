import 'server-only'
import type { createClient } from '@/lib/supabase/server'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/** A reset link only lets someone set a new password for this long after they open it. */
export const RECOVERY_WINDOW_SECONDS = 60 * 60

/** How long after an email-change link is opened the callback treats it as one. */
const EMAIL_CHANGE_WINDOW_SECONDS = 10 * 60

function authMethodStartedAt(amr: unknown, method: string): number | null {
  if (!Array.isArray(amr)) return null
  for (const entry of amr) {
    if (entry && typeof entry === 'object' && (entry as { method?: unknown }).method === method) {
      const timestamp = (entry as { timestamp?: unknown }).timestamp
      return typeof timestamp === 'number' ? timestamp : null
    }
  }
  return null
}

function isRecentAuthMethod(amr: unknown, method: string, windowSeconds: number, nowSeconds: number) {
  const startedAt = authMethodStartedAt(amr, method)
  if (startedAt === null) return false
  return startedAt <= nowSeconds + 60 && nowSeconds - startedAt <= windowSeconds
}

export function isRecentRecovery(amr: unknown, nowSeconds = Date.now() / 1000) {
  return isRecentAuthMethod(amr, 'recovery', RECOVERY_WINDOW_SECONDS, nowSeconds)
}

export function isRecentEmailChange(amr: unknown, nowSeconds = Date.now() / 1000) {
  return isRecentAuthMethod(amr, 'email_change', EMAIL_CHANGE_WINDOW_SECONDS, nowSeconds)
}

/**
 * Reads the sign-in methods from a token Supabase has just issued to this
 * server during the code exchange, so it is not verified a second time here.
 */
export function amrFromIssuedAccessToken(accessToken: string): unknown {
  try {
    const payload = accessToken.split('.')[1]
    if (!payload) return undefined
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).amr
  } catch {
    return undefined
  }
}

export type RecoveryState =
  | { status: 'signed_out' }
  | { status: 'not_recovery' }
  | { status: 'ready'; userId: string; email: string | null }

/** Uses verified claims, so a session that didn't come from a reset link can't change the password here. */
export async function getRecoveryState(supabase: ServerClient): Promise<RecoveryState> {
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims?.sub) return { status: 'signed_out' }
  if (!isRecentRecovery(claims.amr)) return { status: 'not_recovery' }
  return {
    status: 'ready',
    userId: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : null,
  }
}
