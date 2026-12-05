'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { readField } from '@/lib/auth/action-helpers'
import { bookingErrorMessage, UNEXPECTED_BOOKING_MESSAGE } from '@/lib/booking/errors'
import { parseIntakeJson } from '@/lib/booking/intake'
import { createGuestToken, hashGuestToken, isGuestToken } from '@/lib/booking/guest-token'
import { getEmailBaseUrl, notifyGuestVerification, notifyNewBooking } from '@/lib/booking/notify'
import type { ActionState } from '@/lib/booking/types'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const requestSchema = z.object({
  sessionTypeId: z.string().uuid(),
  startsAt: z.string().datetime({ offset: true }),
  note: z.string().max(2000, 'Keep your note under 2,000 characters.'),
  timezone: z.string().max(64),
})

export async function requestBooking(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = requestSchema.safeParse({
    sessionTypeId: readField(formData, 'sessionTypeId'),
    startsAt: readField(formData, 'startsAt'),
    note: readField(formData, 'note'),
    timezone: readField(formData, 'timezone'),
  })

  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors
    return {
      status: 'error',
      message: fieldErrors.note?.[0] ?? 'Pick a time and try again.',
      fieldErrors,
    }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('request_booking', {
    p_session_type_id: parsed.data.sessionTypeId,
    p_starts_at: parsed.data.startsAt,
    p_note: parsed.data.note || null,
    p_timezone: parsed.data.timezone || null,
  })

  revalidatePath('/book')

  if (error) return { status: 'error', message: bookingErrorMessage(error) }

  const row = firstRow(data)
  revalidatePath('/dashboard')
  revalidatePath('/admin')

  if (row?.id) {
    const intake = parseIntakeJson(readField(formData, 'intake'))
    if (intake) {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        const { error: intakeError } = await createAdminClient()
          .from('bookings')
          .update({ intake })
          .eq('id', row.id)
          .eq('user_id', user.id)
        if (intakeError) console.error(`[booking] could not attach intake to ${row.id}: ${intakeError.message}`)
      }
    }
    await scheduleNewBookingEmails(row.id)
  }

  return { status: 'success', reference: row?.reference }
}

const guestSchema = requestSchema.extend({
  name: z.string().trim().min(1, 'Enter your name.').max(120, 'Keep your name under 120 characters.'),
  email: z.string().trim().max(254, 'That email address is too long.').email('Enter a valid email address.'),
  company: z.string().trim().max(160, 'Keep the company name under 160 characters.'),
})

/** Booking request from a visitor without an account. Runs with the service role; the database function enforces every booking rule. */
export async function requestGuestBooking(_previous: ActionState, formData: FormData): Promise<ActionState> {
  // Hidden field that people never see; bots that fill every input get a fake success and nothing is saved.
  if (readField(formData, 'company_website')) return { status: 'success' }

  const parsed = guestSchema.safeParse({
    sessionTypeId: readField(formData, 'sessionTypeId'),
    startsAt: readField(formData, 'startsAt'),
    note: readField(formData, 'note'),
    timezone: readField(formData, 'timezone'),
    name: readField(formData, 'name'),
    email: readField(formData, 'email'),
    company: readField(formData, 'company'),
  })

  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors
    return {
      status: 'error',
      message:
        fieldErrors.name?.[0] ??
        fieldErrors.email?.[0] ??
        fieldErrors.company?.[0] ??
        fieldErrors.note?.[0] ??
        'Pick a time and try again.',
      fieldErrors,
    }
  }

  const { token, hash } = createGuestToken()
  const { data, error } = await createAdminClient().rpc('request_guest_booking', {
    p_session_type_id: parsed.data.sessionTypeId,
    p_starts_at: parsed.data.startsAt,
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_token_hash: hash,
    p_company: parsed.data.company || null,
    p_note: parsed.data.note || null,
    p_timezone: parsed.data.timezone || null,
    p_intake: parseIntakeJson(readField(formData, 'intake')),
  })

  revalidatePath('/book')

  if (error) {
    const message = bookingErrorMessage(error)
    if (message === UNEXPECTED_BOOKING_MESSAGE) console.error(`[booking] guest request failed: ${error.message}`)
    return { status: 'error', message }
  }

  // The request holds no slot and reaches no admin until the guest clicks the emailed link.
  const row = firstRow(data)
  if (row?.id) {
    const bookingId = row.id
    const baseUrl = await getEmailBaseUrl()
    after(() => notifyGuestVerification(bookingId, token, baseUrl))
  }

  return { status: 'success', reference: row?.reference, email: parsed.data.email.toLowerCase() }
}

/** Confirms a guest's email from the link we sent, making their request pending for admin review. */
export async function confirmGuestBooking(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const token = readField(formData, 'token')
  if (!isGuestToken(token)) return { status: 'error', message: bookingErrorMessage({ message: 'link_invalid' }) }

  const { data, error } = await createAdminClient().rpc('verify_guest_booking', {
    p_token_hash: hashGuestToken(token),
  })

  if (error) {
    const message = bookingErrorMessage(error)
    if (message === UNEXPECTED_BOOKING_MESSAGE) console.error(`[booking] guest confirmation failed: ${error.message}`)
    return { status: 'error', message }
  }

  const row = firstRow(data) as { id?: string; reference?: string; newly_verified?: boolean } | null
  if (row?.id && row.newly_verified) {
    revalidatePath('/book')
    revalidatePath('/admin')
    await scheduleNewBookingEmails(row.id)
  }

  return { status: 'success', reference: row?.reference }
}

function firstRow(data: unknown) {
  return (Array.isArray(data) ? data[0] : data) as { id?: string; reference?: string } | null
}

async function scheduleNewBookingEmails(bookingId: string) {
  const baseUrl = await getEmailBaseUrl()
  after(() => notifyNewBooking(bookingId, baseUrl))
}

const cancelSchema = z.object({
  bookingId: z.string().uuid(),
  reason: z.string().max(1000, 'Keep the reason under 1,000 characters.'),
})

export async function cancelBooking(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = cancelSchema.safeParse({
    bookingId: readField(formData, 'bookingId'),
    reason: readField(formData, 'reason'),
  })
  if (!parsed.success) {
    return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Please try again.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc('cancel_booking', {
    p_booking_id: parsed.data.bookingId,
    p_reason: parsed.data.reason || null,
  })
  if (error) return { status: 'error', message: bookingErrorMessage(error) }

  revalidatePath('/dashboard')
  revalidatePath('/admin')
  revalidatePath('/book')
  return { status: 'success', message: 'Booking cancelled.' }
}
