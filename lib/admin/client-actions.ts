'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getAccount } from '@/lib/account/session'
import { readField } from '@/lib/auth/action-helpers'
import type { ActionState } from '@/lib/booking/types'
import { createAdminClient } from '@/lib/supabase/admin'

const UNEXPECTED = 'Something went wrong on our side. Please try again in a moment.'

const MESSAGES: Record<string, string> = {
  not_authorized: 'Only admins can do that.',
  cannot_change_self: "You can't change your own account. Ask another admin.",
  reason_required: 'Add a short reason. Only admins see it.',
  profile_not_found: "We couldn't find that account.",
  status_unchanged: 'The account already has that status.',
  role_unchanged: 'The account already has that role.',
}

function errorMessage(error: { message?: string } | null) {
  const text = error?.message ?? ''
  if (text.includes('last active admin')) {
    return 'At least one active admin is needed. Make someone else an admin first.'
  }
  const key = Object.keys(MESSAGES).find((code) => text.includes(code))
  return key ? MESSAGES[key] : UNEXPECTED
}

const reason = z.string().trim().min(1, MESSAGES.reason_required).max(1000, 'Keep the reason under 1000 characters.')

const statusSchema = z.object({
  profileId: z.string().uuid(),
  status: z.enum(['active', 'rejected', 'banned']),
  reason,
})

const roleSchema = z.object({
  profileId: z.string().uuid(),
  role: z.enum(['user', 'client', 'admin']),
  reason,
})

async function requireAdmin(profileId: string) {
  const { supabase, profile } = await getAccount()
  if (profile.role !== 'admin') return { error: MESSAGES.not_authorized } as const
  if (profile.id === profileId) return { error: MESSAGES.cannot_change_self } as const
  return { supabase } as const
}

function refreshAccountPages(profileId: string) {
  revalidatePath('/admin/clients')
  revalidatePath(`/admin/clients/${profileId}`)
  revalidatePath('/admin/activity')
  revalidatePath('/admin')
}

/**
 * Supabase Auth's ban stops new sign-ins and token refreshes. The proxy also
 * signs banned profiles out on their next request, so access ends right away
 * even before an existing access token expires.
 */
async function syncAuthBan(profileId: string, banned: boolean) {
  const { error } = await createAdminClient().auth.admin.updateUserById(profileId, {
    ban_duration: banned ? '876000h' : 'none',
  })
  if (error) console.error('[admin] Could not update sign-in ban:', error.message)
  return !error
}

export async function setAccountStatus(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = statusSchema.safeParse({
    profileId: readField(formData, 'profileId'),
    status: readField(formData, 'status'),
    reason: readField(formData, 'reason'),
  })
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Please try again.' }

  const { profileId, status } = parsed.data
  const admin = await requireAdmin(profileId)
  if ('error' in admin) return { status: 'error', message: admin.error }

  const { data, error } = await admin.supabase.rpc('set_account_status', {
    p_profile_id: profileId,
    p_status: status,
    p_reason: parsed.data.reason,
  })
  // An unchanged status still re-syncs the sign-in ban, so a retry can finish
  // a ban or restore whose Auth update failed the first time.
  if (error && !error.message.includes('status_unchanged')) {
    return { status: 'error', message: errorMessage(error) }
  }

  const synced = await syncAuthBan(profileId, status === 'banned')
  refreshAccountPages(profileId)

  if (!synced) {
    return {
      status: 'error',
      message:
        status === 'banned'
          ? 'The account is banned here, but the sign-in block did not save. Try again to finish.'
          : 'The account was updated, but sign-in access did not update. Try again to finish.',
    }
  }

  const affected = typeof data === 'number' ? data : 0
  const bookingNote = affected ? ` ${affected} booking${affected === 1 ? '' : 's'} closed.` : ''
  const messages = {
    active: 'Account restored.',
    rejected: `Account rejected.${bookingNote}`,
    banned: `Account banned and signed out.${bookingNote}`,
  }
  return { status: 'success', message: messages[status] }
}

export async function setProfileRole(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = roleSchema.safeParse({
    profileId: readField(formData, 'profileId'),
    role: readField(formData, 'role'),
    reason: readField(formData, 'reason'),
  })
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Please try again.' }

  const admin = await requireAdmin(parsed.data.profileId)
  if ('error' in admin) return { status: 'error', message: admin.error }

  const { error } = await admin.supabase.rpc('set_profile_role', {
    p_profile_id: parsed.data.profileId,
    p_role: parsed.data.role,
    p_reason: parsed.data.reason,
  })
  if (error) return { status: 'error', message: errorMessage(error) }

  refreshAccountPages(parsed.data.profileId)
  return { status: 'success', message: 'Role updated.' }
}
