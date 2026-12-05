import 'server-only'
import { getRequestContext } from '@/lib/auth/request-context'
import { bookingReceivedClientEmail, newBookingAdminEmail } from '@/lib/email/booking-templates'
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
