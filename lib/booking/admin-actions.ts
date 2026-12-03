'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getAccount } from '@/lib/account/session'
import { readField } from '@/lib/auth/action-helpers'
import { getBookingSettings } from '@/lib/booking/data'
import { bookingErrorMessage, UNEXPECTED_BOOKING_MESSAGE } from '@/lib/booking/errors'
import { addDays, timeToMinutes, zonedTimeToUtc } from '@/lib/booking/slots'
import type { ActionState } from '@/lib/booking/types'

const NOT_ADMIN: ActionState = { status: 'error', message: 'Only admins can do that.' }
const NOT_FOUND: ActionState = { status: 'error', message: bookingErrorMessage({ message: 'booking_not_found' }) }

const uuid = z.string().uuid()
const clock = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Use a valid time.')
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date.')

/** The database checks is_admin() too; this only gives a clearer message first. */
async function adminSupabase() {
  const { supabase, profile } = await getAccount()
  return profile.role === 'admin' ? supabase : null
}

function refreshBookingPages() {
  revalidatePath('/admin')
  revalidatePath('/admin/availability')
  revalidatePath('/dashboard')
  revalidatePath('/book')
}

export async function approveBooking(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await adminSupabase()
  if (!supabase) return NOT_ADMIN
  const bookingId = uuid.safeParse(readField(formData, 'bookingId'))
  if (!bookingId.success) return NOT_FOUND

  const { error } = await supabase.rpc('approve_booking', { p_booking_id: bookingId.data })
  if (error) return { status: 'error', message: bookingErrorMessage(error) }

  refreshBookingPages()
  return { status: 'success', message: 'Booking confirmed.' }
}

const rejectSchema = z.object({
  bookingId: uuid,
  reason: z.string().trim().min(1, 'Add a short reason so the client knows why.').max(1000),
})

export async function rejectBooking(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await adminSupabase()
  if (!supabase) return NOT_ADMIN
  const parsed = rejectSchema.safeParse({
    bookingId: readField(formData, 'bookingId'),
    reason: readField(formData, 'reason'),
  })
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Please try again.' }

  const { error } = await supabase.rpc('reject_booking', {
    p_booking_id: parsed.data.bookingId,
    p_reason: parsed.data.reason,
  })
  if (error) return { status: 'error', message: bookingErrorMessage(error) }

  refreshBookingPages()
  return { status: 'success', message: 'Request declined.' }
}

const outcomeSchema = z.object({ bookingId: uuid, outcome: z.enum(['completed', 'no_show']) })

export async function setBookingOutcome(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await adminSupabase()
  if (!supabase) return NOT_ADMIN
  const parsed = outcomeSchema.safeParse({
    bookingId: readField(formData, 'bookingId'),
    outcome: readField(formData, 'outcome'),
  })
  if (!parsed.success) return { status: 'error', message: 'Choose completed or no-show.' }

  const { error } = await supabase.rpc('set_booking_outcome', {
    p_booking_id: parsed.data.bookingId,
    p_status: parsed.data.outcome,
  })
  if (error) return { status: 'error', message: bookingErrorMessage(error) }

  refreshBookingPages()
  return { status: 'success' }
}

const weeklySchema = z
  .object({
    weekday: z.coerce.number().int().min(0).max(6),
    start: clock,
    end: clock,
  })
  .refine((v) => timeToMinutes(v.end) > timeToMinutes(v.start), {
    message: 'The end time must be after the start time.',
  })

export async function addWeeklyHours(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await adminSupabase()
  if (!supabase) return NOT_ADMIN
  const parsed = weeklySchema.safeParse({
    weekday: readField(formData, 'weekday'),
    start: readField(formData, 'start'),
    end: readField(formData, 'end'),
  })
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Check the times.' }

  const { error } = await supabase.from('availability_rules').insert({
    weekday: parsed.data.weekday,
    start_time: parsed.data.start,
    end_time: parsed.data.end,
  })
  if (error) {
    console.error('[admin] Could not add weekly hours:', error.message)
    return { status: 'error', message: UNEXPECTED_BOOKING_MESSAGE }
  }

  refreshBookingPages()
  return { status: 'success', message: 'Hours added.' }
}

export async function deleteWeeklyHours(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await adminSupabase()
  if (!supabase) return NOT_ADMIN
  const ruleId = uuid.safeParse(readField(formData, 'ruleId'))
  if (!ruleId.success) return { status: 'error', message: 'Those hours were not found.' }

  const { error } = await supabase.from('availability_rules').delete().eq('id', ruleId.data)
  if (error) {
    console.error('[admin] Could not delete weekly hours:', error.message)
    return { status: 'error', message: UNEXPECTED_BOOKING_MESSAGE }
  }

  refreshBookingPages()
  return { status: 'success' }
}

const blockedSchema = z.object({
  startDate: isoDate,
  endDate: isoDate.or(z.literal('')),
  startTime: clock.or(z.literal('')),
  endTime: clock.or(z.literal('')),
  reason: z.string().trim().max(300, 'Keep the note under 300 characters.'),
})

export async function addBlockedTime(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await adminSupabase()
  if (!supabase) return NOT_ADMIN
  const parsed = blockedSchema.safeParse({
    startDate: readField(formData, 'startDate'),
    endDate: readField(formData, 'endDate'),
    startTime: readField(formData, 'startTime'),
    endTime: readField(formData, 'endTime'),
    reason: readField(formData, 'reason'),
  })
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Check the dates.' }

  const { startDate, startTime, endTime, reason } = parsed.data
  const endDate = parsed.data.endDate || startDate
  if (Boolean(startTime) !== Boolean(endTime)) {
    return { status: 'error', message: 'Add both a start and end time, or leave both empty to block whole days.' }
  }

  const { business_timezone: timeZone } = await getBookingSettings()
  const startsAt = startTime
    ? zonedTimeToUtc(startDate, timeToMinutes(startTime), timeZone)
    : zonedTimeToUtc(startDate, 0, timeZone)
  const endsAt = endTime
    ? zonedTimeToUtc(endDate, timeToMinutes(endTime), timeZone)
    : zonedTimeToUtc(addDays(endDate, 1), 0, timeZone)

  if (startsAt === null || endsAt === null || endsAt <= startsAt) {
    return { status: 'error', message: 'The end must be after the start.' }
  }
  if (endsAt - startsAt > 366 * 86_400_000) {
    return { status: 'error', message: 'Block at most one year at a time.' }
  }

  const { error } = await supabase.from('availability_exceptions').insert({
    kind: 'blocked',
    starts_at: new Date(startsAt).toISOString(),
    ends_at: new Date(endsAt).toISOString(),
    reason: reason || null,
  })
  if (error) {
    console.error('[admin] Could not block time:', error.message)
    return { status: 'error', message: UNEXPECTED_BOOKING_MESSAGE }
  }

  refreshBookingPages()
  return { status: 'success', message: 'Time blocked.' }
}

export async function deleteBlockedTime(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await adminSupabase()
  if (!supabase) return NOT_ADMIN
  const exceptionId = uuid.safeParse(readField(formData, 'exceptionId'))
  if (!exceptionId.success) return { status: 'error', message: 'That blocked time was not found.' }

  const { error } = await supabase.from('availability_exceptions').delete().eq('id', exceptionId.data)
  if (error) {
    console.error('[admin] Could not remove blocked time:', error.message)
    return { status: 'error', message: UNEXPECTED_BOOKING_MESSAGE }
  }

  refreshBookingPages()
  return { status: 'success' }
}
