import type { AuthError } from '@supabase/supabase-js'

const RATE_LIMIT_CODES = new Set(['over_request_rate_limit', 'over_email_send_rate_limit'])

export const RATE_LIMIT_MESSAGE = 'Too many attempts. Please wait a few minutes and try again.'
export const UNEXPECTED_MESSAGE = 'Something went wrong on our side. Please try again in a moment.'
export const FIX_FIELDS_MESSAGE = 'Check the highlighted fields and try again.'
export const EMAIL_NOT_AUTHORIZED_MESSAGE =
  "We couldn't send an email to this address right now. Please contact us and we'll help."
export const WEAK_PASSWORD_ERROR =
  'This password is too weak or has appeared in a known data breach. Try a longer, unique one.'

export function readField(formData: FormData, name: string) {
  const value = formData.get(name)
  return typeof value === 'string' ? value : ''
}

export function isRateLimited(error: Pick<AuthError, 'status' | 'code'>) {
  return error.status === 429 || (error.code !== undefined && RATE_LIMIT_CODES.has(error.code))
}
