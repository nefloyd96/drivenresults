import 'server-only'
import { getRequestContext } from '@/lib/auth/request-context'
import { bookingReceivedClientEmail, guestVerifyEmail, newBookingAdminEmail } from '@/lib/email/booking-templates'
import { sendEmail, type EmailSender } from '@/lib/email/send'
import { createAdminClient } from '@/lib/supabase/admin'
import { intakeRows } from './intake'
import { formatLongDate, formatTimeRange, timeZoneAbbreviation } from './format'

const PRODUCTION_FALLBACK_URL = 'https://drvnresults.com'

/** Base URL for links in emails. Production uses the project domain, never the request's Host header. */
export async function getEmailBaseUrl() {
  if (process.env.VERCEL_ENV === 'production') {
    const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL
    return domain ? `https://${domain}` : PRODUCTION_FALLBACK_URL
  }
  const { origin } = await getRequestContext()
  return origin || PRODUCTION_FALLBACK_URL
}

function describeWhen(startsAt: string, endsAt: string, timeZone: string) {
  return `${formatLongDate(startsAt, timeZone)}, ${formatTimeRange(startsAt, endsAt, timeZone)} ${timeZoneAbbreviation(timeZone, Date.parse(startsAt))}`
}

function describeDuration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  if (minutes % 60 === 0) {
    const hours = minutes / 60
    return hours === 1 ? '1 hour' : `${hours} hours`
  }
  return minutes === 1 ? '1 minute' : `${minutes} minutes`
}

/** Sends a guest the link that confirms their email and turns the request into a pending booking. */
export async function notifyGuestVerification(bookingId: string, token: string, baseUrl: string) {
  const db = createAdminClient()

  const [{ data: booking }, { data: settings }] = await Promise.all([
    db
      .from('bookings')
      .select(
        'id, reference, session_type_id, starts_at, ends_at, timezone_at_booking, guest_name, guest_email, guest_verify_expires_at, created_at',
      )
      .eq('id', bookingId)
      .maybeSingle(),
    db
      .from('app_settings')
      .select('business_timezone, email_sender_name, email_from_address, email_reply_to')
      .eq('id', true)
      .single(),
  ])

  if (!booking?.guest_email || !settings) {
    console.error(`[email] guest verification ${bookingId}: booking or settings not found`)
    return
  }

  const { data: sessionType } = await db
    .from('session_types')
    .select('name')
    .eq('id', booking.session_type_id)
    .maybeSingle()

  const timeZone = booking.timezone_at_booking || settings.business_timezone
  const message = guestVerifyEmail({
    reference: booking.reference,
    sessionName: sessionType?.name ?? 'Strategy call',
    firstName: booking.guest_name?.trim().split(/\s+/)[0] || 'there',
    when: describeWhen(booking.starts_at, booking.ends_at, timeZone),
    confirmUrl: `${baseUrl}/book/confirm?token=${encodeURIComponent(token)}`,
    validFor: describeDuration(Date.parse(booking.guest_verify_expires_at) - Date.parse(booking.created_at)),
  })

  await sendEmail(
    { name: settings.email_sender_name, from: settings.email_from_address, replyTo: settings.email_reply_to },
    { template: 'guest_booking_verify', to: [booking.guest_email], bookingId: booking.id, ...message },
  )
}

/** Emails every admin about a new request and sends the client a receipt. */
export async function notifyNewBooking(bookingId: string, baseUrl: string) {
  const db = createAdminClient()

  const [{ data: booking }, { data: settings }, { data: admins }] = await Promise.all([
    db
      .from('bookings')
      .select(
        'id, reference, user_id, session_type_id, starts_at, ends_at, client_note, timezone_at_booking, guest_name, guest_email, guest_company, intake',
      )
      .eq('id', bookingId)
      .maybeSingle(),
    db
      .from('app_settings')
      .select('business_timezone, admin_notification_emails, email_sender_name, email_from_address, email_reply_to')
      .eq('id', true)
      .single(),
    db.from('profiles').select('email').eq('role', 'admin').eq('status', 'active'),
  ])

  if (!booking || !settings) {
    console.error(`[email] new booking ${bookingId}: booking or settings not found`)
    return
  }

  const [{ data: sessionType }, { data: client }] = await Promise.all([
    db.from('session_types').select('name').eq('id', booking.session_type_id).maybeSingle(),
    booking.user_id
      ? db.from('profiles').select('email, full_name, company').eq('id', booking.user_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const sender: EmailSender = {
    name: settings.email_sender_name,
    from: settings.email_from_address,
    replyTo: settings.email_reply_to,
  }
  const sessionName = sessionType?.name ?? 'Session'
  const isGuest = !booking.user_id && Boolean(booking.guest_email)
  const clientEmail = client?.email ?? booking.guest_email ?? ''
  const clientName = client?.full_name?.trim() || booking.guest_name?.trim() || clientEmail || 'A client'
  const businessTz = settings.business_timezone
  const clientTz = booking.timezone_at_booking || businessTz

  const adminRecipients = [
    ...(admins ?? []).map((row) => row.email),
    ...(settings.admin_notification_emails ?? []),
  ].filter(Boolean)
  // Until the first admin signs up, alerts go to the reply-to inbox instead of nowhere.
  if (adminRecipients.length === 0) adminRecipients.push(settings.email_reply_to)

  const adminEmail = newBookingAdminEmail({
    reference: booking.reference,
    sessionName,
    clientName,
    clientEmail,
    company: client?.company ?? booking.guest_company ?? null,
    note: booking.client_note,
    isGuest,
    intake: intakeRows(booking.intake),
    whenBusiness: describeWhen(booking.starts_at, booking.ends_at, businessTz),
    whenClient: clientTz !== businessTz ? describeWhen(booking.starts_at, booking.ends_at, clientTz) : null,
    adminUrl: `${baseUrl}/admin`,
  })

  const sends = [
    sendEmail(sender, {
      template: 'booking_request_admin',
      to: adminRecipients,
      replyTo: clientEmail || undefined,
      bookingId: booking.id,
      ...adminEmail,
    }),
  ]

  if (clientEmail) {
    const clientMessage = bookingReceivedClientEmail({
      reference: booking.reference,
      sessionName,
      firstName: clientName.split(/\s+/)[0] || 'there',
      when: describeWhen(booking.starts_at, booking.ends_at, clientTz),
      dashboardUrl: isGuest ? null : `${baseUrl}/dashboard`,
    })
    sends.push(
      sendEmail(sender, {
        template: 'booking_request_client',
        to: [clientEmail],
        bookingId: booking.id,
        ...clientMessage,
      }),
    )
  }

  await Promise.allSettled(sends)
}
