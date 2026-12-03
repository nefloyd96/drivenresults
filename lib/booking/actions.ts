'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { readField } from '@/lib/auth/action-helpers'
import { bookingErrorMessage } from '@/lib/booking/errors'
import { getEmailBaseUrl, notifyNewBooking } from '@/lib/booking/notify'
import type { ActionState } from '@/lib/booking/types'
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

  const row = (Array.isArray(data) ? data[0] : data) as { id?: string; reference?: string } | null
  revalidatePath('/dashboard')
  revalidatePath('/admin')

  if (row?.id) {
    const bookingId = row.id
    const baseUrl = await getEmailBaseUrl()
    after(() => notifyNewBooking(bookingId, baseUrl))
  }

  return { status: 'success', reference: row?.reference }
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
