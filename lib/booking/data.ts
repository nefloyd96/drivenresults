import 'server-only'
import type { BookingCalendar, SlotSessionType, SlotSettings } from '@/lib/booking/slots'
import type { BookingStatus } from '@/lib/booking/types'
import { createAdminClient } from '@/lib/supabase/admin'
import type { createClient } from '@/lib/supabase/server'

export type ServerClient = Awaited<ReturnType<typeof createClient>>

export type LocationType = 'google_meet' | 'phone' | 'in_person'

export type PublicSessionType = SlotSessionType & {
  slug: string
  name: string
  short_description: string | null
  description: string | null
  location_type: LocationType
  price_note: string | null
}

export type BookingSettings = SlotSettings & {
  business_name: string
  client_cancellation_cutoff_hours: number
  pending_expiry_hours: number
  default_buffer_before_minutes: number
  default_buffer_after_minutes: number
}

export type BookingRow = {
  id: string
  reference: string
  starts_at: string
  ends_at: string
  status: BookingStatus
  client_note: string | null
  rejection_reason: string | null
  cancellation_reason: string | null
  session_type: { name: string } | null
}

export const SESSION_TYPE_COLUMNS =
  'id, slug, name, short_description, description, duration_minutes, buffer_before_minutes, buffer_after_minutes, min_notice_hours, max_advance_days, max_per_day, location_type, price_note'

const SETTINGS_COLUMNS =
  'business_name, business_timezone, slot_interval_minutes, min_notice_hours, booking_window_days, client_cancellation_cutoff_hours, pending_expiry_hours, default_buffer_before_minutes, default_buffer_after_minutes'

export const BOOKING_COLUMNS =
  'id, reference, starts_at, ends_at, status, client_note, rejection_reason, cancellation_reason, session_type:session_types(name)'

const DEFAULT_SETTINGS: BookingSettings = {
  business_name: 'DRVN Results',
  business_timezone: 'America/Chicago',
  slot_interval_minutes: 30,
  min_notice_hours: 24,
  booking_window_days: 60,
  client_cancellation_cutoff_hours: 24,
  pending_expiry_hours: 72,
  default_buffer_before_minutes: 0,
  default_buffer_after_minutes: 0,
}

export async function getPublicSessionTypes(supabase: ServerClient) {
  const { data, error } = await supabase
    .from('session_types')
    .select(SESSION_TYPE_COLUMNS)
    .eq('is_active', true)
    .is('archived_at', null)
    .order('sort_order')
    .order('name')
  if (error) console.error('[booking] Could not load session types:', error.message)
  return (data ?? []) as PublicSessionType[]
}

/** Read with the service role so buffers, which are not public, are included. */
export async function getBookingSettings(): Promise<BookingSettings> {
  const { data, error } = await createAdminClient().from('app_settings').select(SETTINGS_COLUMNS).maybeSingle()
  if (error) console.error('[booking] Could not load settings:', error.message)
  return { ...DEFAULT_SETTINGS, ...((data as Partial<BookingSettings> | null) ?? {}) }
}

export async function getBookingCalendar(
  supabase: ServerClient,
  sessionTypeId: string,
  from: Date,
  to: Date,
): Promise<BookingCalendar> {
  const { data, error } = await supabase.rpc('get_booking_calendar', {
    p_session_type_id: sessionTypeId,
    p_from: from.toISOString(),
    p_to: to.toISOString(),
  })
  if (error) console.error('[booking] Could not load calendar:', error.message)
  return (data as BookingCalendar | null) ?? { rules: [], exceptions: [], busy: [] }
}

/** Pending requests that are too old or already started stop holding their slot. */
export async function expireStalePendingBookings() {
  const { error } = await createAdminClient().rpc('expire_pending_bookings')
  if (error) console.error('[booking] Could not expire pending bookings:', error.message)
}
