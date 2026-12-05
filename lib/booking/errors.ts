const MESSAGES: Record<string, string> = {
  not_authenticated: 'Please log in and try again.',
  not_authorized: 'Only admins can do that.',
  account_not_active: "Your account can't make bookings right now. Please contact us for help.",
  session_unavailable: 'That session is no longer offered.',
  too_soon: 'That time is too soon to book. Please pick a later time.',
  too_far: 'That time is too far ahead. Please pick an earlier date.',
  guest_too_many_pending: 'You already have 2 requests waiting for review. We will reply to those first.',
  guest_requests_full:
    "We're working through a lot of requests right now. Please try again tomorrow, or create a free account to book now.",
  link_invalid: "This confirmation link didn't work. Please request your time again.",
  link_expired: 'This confirmation link has expired. Please request your time again.',
  name_required: 'Enter your name.',
  invalid_email: 'Enter a valid email address.',
  too_many_pending: 'You already have 3 requests waiting for review. We will reply to those first.',
  slot_unavailable: 'That time is no longer available. Please pick another.',
  day_full: 'That day is fully booked. Please pick another day.',
  slot_taken: 'Someone just booked that time. Please pick another.',
  booking_not_found: "We couldn't find that booking.",
  booking_not_cancellable: 'This booking can no longer be cancelled.',
  too_late_to_cancel: "It's too close to the session to cancel online. Please email us instead.",
  booking_not_pending: 'This request has already been handled.',
  booking_in_past: "This request's time has already passed. Decline it instead.",
  reason_required: 'Add a short reason so the client knows why.',
  invalid_outcome: 'Choose completed or no-show.',
  booking_not_finished: 'You can record the outcome once the session has started.',
}

export const UNEXPECTED_BOOKING_MESSAGE = 'Something went wrong on our side. Please try again in a moment.'

/** Maps an error raised by a booking database function to a readable message. */
export function bookingErrorMessage(error: { message?: string } | null | undefined) {
  const text = error?.message ?? ''
  const key = Object.keys(MESSAGES).find((code) => text === code || text.includes(code))
  return key ? MESSAGES[key] : UNEXPECTED_BOOKING_MESSAGE
}
