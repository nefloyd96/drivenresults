'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { changeEmailSchema, changePasswordSchema, profileSchema } from '@/lib/account/schemas'
import {
  EMAIL_NOT_AUTHORIZED_MESSAGE,
  FIX_FIELDS_MESSAGE,
  RATE_LIMIT_MESSAGE,
  UNEXPECTED_MESSAGE,
  WEAK_PASSWORD_ERROR,
  isRateLimited,
  readField,
} from '@/lib/auth/action-helpers'
import { recordLoginEvent } from '@/lib/auth/login-events'
import { authCallbackUrl } from '@/lib/auth/redirects'
import { getRequestContext } from '@/lib/auth/request-context'
import type { AuthFormState } from '@/lib/auth/types'
import { verifyCurrentPassword } from '@/lib/auth/verify-password'
import { createClient } from '@/lib/supabase/server'

type ServerClient = Awaited<ReturnType<typeof createClient>>

const WRONG_PASSWORD_ERROR = "That password isn't correct."
const REAUTH_MESSAGE = 'For your security, log out and log back in, then try again.'

async function requireUser(supabase: ServerClient, returnTo: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) redirect(`/login?next=${encodeURIComponent(returnTo)}`)
  return { id: user.id, email: user.email }
}

async function checkCurrentPassword(
  user: { id: string; email: string },
  password: string,
): Promise<AuthFormState | null> {
  const result = await verifyCurrentPassword({ email: user.email, password, userId: user.id })
  if (result === 'valid') return null
  if (result === 'rate_limited') return { status: 'error', message: RATE_LIMIT_MESSAGE }
  if (result === 'invalid') {
    await recordLoginEvent({ eventType: 'sign_in_failed', profileId: user.id, email: user.email })
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: { currentPassword: [WRONG_PASSWORD_ERROR] },
    }
  }
  return { status: 'error', message: UNEXPECTED_MESSAGE }
}

export async function updateProfile(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = {
    fullName: readField(formData, 'fullName'),
    company: readField(formData, 'company'),
    phone: readField(formData, 'phone'),
    website: readField(formData, 'website'),
    timezone: readField(formData, 'timezone'),
  }
  const parsed = profileSchema.safeParse(values)

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    }
  }

  const supabase = await createClient()
  const user = await requireUser(supabase, '/account/profile')
  const { fullName, company, phone, website, timezone } = parsed.data

  // Row level security limits this to the signed-in user's row, and column
  // grants stop role and status from being changed here.
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: fullName,
      company: company || null,
      phone: phone || null,
      website: website || null,
      timezone,
    })
    .eq('id', user.id)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    console.error('[account] Profile update failed:', error?.code ?? 'no row updated')
    return { status: 'error', message: UNEXPECTED_MESSAGE, values }
  }

  revalidatePath('/account', 'layout')
  revalidatePath('/dashboard', 'layout')

  return {
    status: 'success',
    message: 'Profile saved.',
    values: { fullName, company, phone, website, timezone },
  }
}

export async function changePassword(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = changePasswordSchema.safeParse({
    currentPassword: readField(formData, 'currentPassword'),
    password: readField(formData, 'password'),
  })

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const supabase = await createClient()
  const user = await requireUser(supabase, '/account/security')
  const failedCheck = await checkCurrentPassword(user, parsed.data.currentPassword)
  if (failedCheck) return failedCheck

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })

  if (error) {
    if (error.code === 'same_password') {
      return {
        status: 'error',
        message: FIX_FIELDS_MESSAGE,
        fieldErrors: { password: ['Choose a password that is different from your current one.'] },
      }
    }
    if (error.code === 'weak_password') {
      return {
        status: 'error',
        message: 'Choose a stronger password.',
        fieldErrors: { password: [WEAK_PASSWORD_ERROR] },
      }
    }
    if (error.code === 'reauthentication_needed') return { status: 'error', message: REAUTH_MESSAGE }
    if (isRateLimited(error)) return { status: 'error', message: RATE_LIMIT_MESSAGE }
    console.error('[account] Password change failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE }
  }

  await recordLoginEvent({ eventType: 'password_changed', profileId: user.id, email: user.email })

  // Anyone who knew the old password could still be signed in elsewhere.
  const { error: signOutError } = await supabase.auth.signOut({ scope: 'others' })
  if (signOutError) {
    console.error('[account] Sign-out of other devices failed:', signOutError.code ?? signOutError.status)
  }

  revalidatePath('/account/security')

  return {
    status: 'success',
    message: 'Password changed. Any other devices signed in to your account have been logged out.',
  }
}

export async function changeEmail(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { newEmail: readField(formData, 'newEmail') }
  const parsed = changeEmailSchema.safeParse({
    newEmail: values.newEmail,
    currentPassword: readField(formData, 'currentPassword'),
  })

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    }
  }

  const { newEmail, currentPassword } = parsed.data
  const supabase = await createClient()
  const user = await requireUser(supabase, '/account/security')

  if (newEmail === user.email.toLowerCase()) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: { newEmail: ['This is already your email address.'] },
      values,
    }
  }

  const failedCheck = await checkCurrentPassword(user, currentPassword)
  if (failedCheck) return { ...failedCheck, values }

  const { origin } = await getRequestContext()
  const { error } = await supabase.auth.updateUser(
    { email: newEmail },
    { emailRedirectTo: authCallbackUrl(origin) },
  )

  // An address that already has an account gets the same reply, so this form
  // can't be used to find out who is registered.
  if (error && error.code !== 'email_exists') {
    if (error.code === 'email_address_invalid') {
      return {
        status: 'error',
        message: FIX_FIELDS_MESSAGE,
        fieldErrors: { newEmail: ["This email address can't be used. Try a different one."] },
        values,
      }
    }
    if (error.code === 'email_address_not_authorized') {
      return { status: 'error', message: EMAIL_NOT_AUTHORIZED_MESSAGE, values }
    }
    if (error.code === 'reauthentication_needed') return { status: 'error', message: REAUTH_MESSAGE, values }
    if (isRateLimited(error)) return { status: 'error', message: RATE_LIMIT_MESSAGE, values }
    console.error('[account] Email change failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE, values }
  }

  revalidatePath('/account/security')

  return {
    status: 'success',
    message: `If ${newEmail} can be used, a confirmation link is on its way there. You may get one at ${user.email} too. Open each link in this browser to finish. Until then, keep logging in with ${user.email}.`,
  }
}

export async function signOutOtherDevices(): Promise<AuthFormState> {
  const supabase = await createClient()
  await requireUser(supabase, '/account/security')
  const { error } = await supabase.auth.signOut({ scope: 'others' })

  if (error) {
    console.error('[account] Sign-out of other devices failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE }
  }

  return { status: 'success', message: 'Every other device has been logged out. This one stays signed in.' }
}
