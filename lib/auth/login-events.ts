import 'server-only'
import { getRequestContext } from '@/lib/auth/request-context'
import { createAdminClient } from '@/lib/supabase/admin'

export type LoginEventType =
  | 'sign_in'
  | 'sign_in_failed'
  | 'sign_out'
  | 'password_reset_requested'
  | 'password_changed'
  | 'email_changed'

/** Never throws: a logging failure must not block someone from signing in. */
export async function recordLoginEvent({
  eventType,
  profileId,
  email,
}: {
  eventType: LoginEventType
  profileId?: string | null
  email?: string | null
}) {
  try {
    const admin = createAdminClient()
    const context = await getRequestContext()
    const normalizedEmail = email?.trim().toLowerCase().slice(0, 320) || null

    let resolvedProfileId = profileId ?? null
    if (!resolvedProfileId && normalizedEmail) {
      const { data } = await admin
        .from('profiles')
        .select('id')
        .eq('email', normalizedEmail)
        .limit(1)
        .maybeSingle()
      resolvedProfileId = data?.id ?? null
    }

    const { error } = await admin.from('login_events').insert({
      profile_id: resolvedProfileId,
      email: normalizedEmail,
      event_type: eventType,
      ip_address: context.ip,
      user_agent: context.userAgent,
      country: context.country,
      city: context.city,
    })

    if (error) console.error('[auth] Could not record login event:', error.code)
  } catch {
    console.error('[auth] Could not record login event')
  }
}
