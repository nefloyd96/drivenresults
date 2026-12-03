'use server'

import type { AuthError } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { recordLoginEvent } from '@/lib/auth/login-events'
import { authCallbackUrl, safeNextPath } from '@/lib/auth/redirects'
import { getRecoveryState } from '@/lib/auth/recovery'
import { getRequestContext } from '@/lib/auth/request-context'
import { emailOnlySchema, newPasswordSchema, signInSchema, signUpSchema } from '@/lib/auth/schemas'
import type { AuthFormState } from '@/lib/auth/types'
import { createClient } from '@/lib/supabase/server'

const RATE_LIMIT_CODES = new Set(['over_request_rate_limit', 'over_email_send_rate_limit'])
const RATE_LIMIT_MESSAGE = 'Too many attempts. Please wait a few minutes and try again.'
const UNEXPECTED_MESSAGE = 'Something went wrong on our side. Please try again in a moment.'
const FIX_FIELDS_MESSAGE = 'Check the highlighted fields and try again.'
const EMAIL_NOT_AUTHORIZED_MESSAGE =
  "We couldn't send an email to this address right now. Please contact us and we'll help."

function readField(formData: FormData, name: string) {
  const value = formData.get(name)
  return typeof value === 'string' ? value : ''
}

function isRateLimited(error: AuthError) {
  return error.status === 429 || (error.code !== undefined && RATE_LIMIT_CODES.has(error.code))
}

export async function signUp(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = {
    fullName: readField(formData, 'fullName'),
    email: readField(formData, 'email'),
    company: readField(formData, 'company'),
  }
  const parsed = signUpSchema.safeParse({
    ...values,
    password: readField(formData, 'password'),
    timezone: readField(formData, 'timezone'),
  })

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    }
  }

  const { fullName, email, company, password, timezone } = parsed.data
  const { origin } = await getRequestContext()
  const supabase = await createClient()
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: authCallbackUrl(origin),
      data: {
        full_name: fullName,
        company: company || undefined,
        timezone: timezone || undefined,
      },
    },
  })

  // An existing address gets the same "check your email" screen as a new one,
  // so the form can't be used to find out who has an account.
  if (error && error.code !== 'user_already_exists') {
    if (isRateLimited(error)) return { status: 'error', message: RATE_LIMIT_MESSAGE, values }
    if (error.code === 'weak_password') {
      return {
        status: 'error',
        message: 'Choose a stronger password.',
        fieldErrors: {
          password: [
            'This password is too weak or has appeared in a known data breach. Try a longer, unique one.',
          ],
        },
        values,
      }
    }
    if (error.code === 'email_address_invalid') {
      return {
        status: 'error',
        message: FIX_FIELDS_MESSAGE,
        fieldErrors: { email: ["This email address can't be used. Try a different one."] },
        values,
      }
    }
    if (error.code === 'email_address_not_authorized') {
      return { status: 'error', message: EMAIL_NOT_AUTHORIZED_MESSAGE, values }
    }

    console.error('[auth] Sign-up failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE, values }
  }

  redirect('/signup/check-email')
}

export async function signIn(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { email: readField(formData, 'email') }
  const next = safeNextPath(readField(formData, 'next'))
  const parsed = signInSchema.safeParse({ email: values.email, password: readField(formData, 'password') })

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    }
  }

  const { email, password } = parsed.data
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    // Supabase only reports this after the password matched, so it reveals nothing new.
    if (error.code === 'email_not_confirmed') {
      return {
        status: 'error',
        code: 'email_not_confirmed',
        message: 'Confirm your email address before logging in. Need a new link? Send one below.',
        values: { email },
      }
    }
    if (isRateLimited(error)) return { status: 'error', message: RATE_LIMIT_MESSAGE, values }
    if (error.code === 'invalid_credentials') {
      await recordLoginEvent({ eventType: 'sign_in_failed', email })
      return { status: 'error', message: 'Invalid email or password.', values }
    }

    console.error('[auth] Sign-in failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE, values }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('status')
    .eq('id', data.user.id)
    .maybeSingle()

  if (!profile || profile.status === 'banned') {
    await recordLoginEvent({ eventType: 'sign_in_failed', profileId: data.user.id, email })
    await supabase.auth.signOut()
    return {
      status: 'error',
      message: "This account can't sign in. If you think this is a mistake, please contact us.",
      values,
    }
  }

  await recordLoginEvent({ eventType: 'sign_in', profileId: data.user.id, email })
  redirect(next)
}

export async function resendConfirmation(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = { email: readField(formData, 'email') }
  const parsed = emailOnlySchema.safeParse(values)

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    }
  }

  const { origin } = await getRequestContext()
  const supabase = await createClient()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: parsed.data.email,
    options: { emailRedirectTo: authCallbackUrl(origin) },
  })

  if (error) {
    if (isRateLimited(error)) return { status: 'error', message: RATE_LIMIT_MESSAGE, values }
    if (error.code === 'email_address_not_authorized') {
      return { status: 'error', message: EMAIL_NOT_AUTHORIZED_MESSAGE, values }
    }
    console.error('[auth] Resend confirmation failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE, values }
  }

  return {
    status: 'success',
    message: 'If that address has an account waiting for confirmation, a new link is on its way.',
    values: { email: parsed.data.email },
  }
}

export async function requestPasswordReset(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = { email: readField(formData, 'email') }
  const parsed = emailOnlySchema.safeParse(values)

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    }
  }

  const { email } = parsed.data
  const { origin } = await getRequestContext()
  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: authCallbackUrl(origin),
  })

  if (error) {
    if (isRateLimited(error)) return { status: 'error', message: RATE_LIMIT_MESSAGE, values }
    if (error.code === 'email_address_not_authorized') {
      return { status: 'error', message: EMAIL_NOT_AUTHORIZED_MESSAGE, values }
    }
    console.error('[auth] Password reset request failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE, values }
  }

  await recordLoginEvent({ eventType: 'password_reset_requested', email })

  // Same reply whether or not the address has an account.
  return {
    status: 'success',
    message:
      'If an account uses that address, a reset link is on its way. It works for one hour, in this browser or any other.',
    values: { email },
  }
}

const RESET_EXPIRED_MESSAGE = 'This reset link has expired. Request a new one to continue.'

export async function updatePassword(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = newPasswordSchema.safeParse({ password: readField(formData, 'password') })

  if (!parsed.success) {
    return {
      status: 'error',
      message: FIX_FIELDS_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const supabase = await createClient()
  const recovery = await getRecoveryState(supabase)
  if (recovery.status !== 'ready') return { status: 'error', message: RESET_EXPIRED_MESSAGE }

  const { data: profile } = await supabase
    .from('profiles')
    .select('status')
    .eq('id', recovery.userId)
    .maybeSingle()

  if (!profile || profile.status === 'banned') {
    await supabase.auth.signOut()
    return {
      status: 'error',
      message: "This account can't sign in. If you think this is a mistake, please contact us.",
    }
  }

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
        fieldErrors: {
          password: [
            'This password is too weak or has appeared in a known data breach. Try a longer, unique one.',
          ],
        },
      }
    }
    if (isRateLimited(error)) return { status: 'error', message: RATE_LIMIT_MESSAGE }
    if (error.code === 'session_not_found' || error.code === 'reauthentication_needed') {
      return { status: 'error', message: RESET_EXPIRED_MESSAGE }
    }
    console.error('[auth] Password update failed:', error.code ?? error.status)
    return { status: 'error', message: UNEXPECTED_MESSAGE }
  }

  await recordLoginEvent({
    eventType: 'password_changed',
    profileId: recovery.userId,
    email: recovery.email,
  })

  // A reset can mean someone else had the old password, so end every session,
  // including the one the reset link opened.
  const { error: signOutError } = await supabase.auth.signOut({ scope: 'global' })
  if (signOutError) {
    console.error('[auth] Sign-out after password reset failed:', signOutError.code ?? signOutError.status)
    await supabase.auth.signOut({ scope: 'local' })
  }

  redirect('/login?password_reset=1')
}

export async function signOut() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) await recordLoginEvent({ eventType: 'sign_out', profileId: user.id, email: user.email })
  await supabase.auth.signOut()
  redirect('/login?signed_out=1')
}
