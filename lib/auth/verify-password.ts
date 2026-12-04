import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { isRateLimited } from '@/lib/auth/action-helpers'

export type PasswordCheck = 'valid' | 'invalid' | 'rate_limited' | 'error'

/**
 * Confirms the current password with a throwaway client, so the visitor's own
 * session cookies are never replaced. The extra session it opens is revoked
 * straight away.
 */
export async function verifyCurrentPassword({
  email,
  password,
  userId,
}: {
  email: string
  password: string
  userId: string
}): Promise<PasswordCheck> {
  const verifier = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  )

  const { data, error } = await verifier.auth.signInWithPassword({ email, password })

  if (error) {
    if (isRateLimited(error)) return 'rate_limited'
    if (error.code === 'invalid_credentials') return 'invalid'
    console.error('[auth] Password check failed:', error.code ?? error.status)
    return 'error'
  }

  const { error: signOutError } = await verifier.auth.signOut({ scope: 'local' })
  if (signOutError) console.error('[auth] Could not close password check session:', signOutError.code)

  return data.user.id === userId ? 'valid' : 'invalid'
}
