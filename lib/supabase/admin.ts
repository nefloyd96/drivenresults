import 'server-only'
import { createClient } from '@supabase/supabase-js'

/**
 * Service-role client for trusted server code only (login history, admin
 * actions). It bypasses row level security, so never use it to answer a
 * user's own request when the regular server client would do.
 */
export function createAdminClient() {
  return createClient(
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
}
