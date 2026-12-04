import Link from 'next/link'
import { CalendarPlus } from 'lucide-react'
import { ActionForm, textareaClass } from '@/components/booking/action-form'
import { StatusBadge } from '@/components/booking/status-badge'
import { cancelBooking } from '@/lib/booking/actions'
import type { BookingRow } from '@/lib/booking/data'
import { formatBookingWhen } from '@/lib/booking/format'

function isUpcoming(booking: BookingRow, now: number) {
  return (booking.status === 'pending' || booking.status === 'confirmed') && Date.parse(booking.ends_at) > now
}

function BookingCard({
  booking,
  timeZone,
  cancellable,
  lateNotice,
}: {
  booking: BookingRow
  timeZone: string
  cancellable: boolean
  lateNotice?: string
}) {
  const reason =
    booking.status === 'rejected'
      ? booking.rejection_reason
      : booking.status === 'cancelled'
        ? booking.cancellation_reason
        : null

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-base font-bold text-foreground">{booking.session_type?.name ?? 'Session'}</h3>
          <p className="text-sm text-muted-foreground">
            {formatBookingWhen(booking.starts_at, booking.ends_at, timeZone)}
          </p>
          <p className="font-mono text-xs text-muted-foreground">{booking.reference}</p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      {booking.status === 'pending' ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          {"We're reviewing this request. This time is held for you until we reply."}
        </p>
      ) : null}

      {reason ? <p className="text-sm leading-relaxed text-muted-foreground">Note: {reason}</p> : null}

      {cancellable ? (
        <details className="group border-t border-border pt-4">
          <summary className="cursor-pointer text-sm font-semibold text-muted-foreground transition hover:text-primary">
            {booking.status === 'pending' ? 'Withdraw request' : 'Cancel booking'}
          </summary>
          <ActionForm
            action={cancelBooking}
            submitLabel={booking.status === 'pending' ? 'Withdraw this request' : 'Cancel this booking'}
            pendingLabel="Cancelling"
            variant="outline"
            className="mt-4"
          >
            <input type="hidden" name="bookingId" value={booking.id} />
            <label htmlFor={`cancel-reason-${booking.id}`} className="text-sm font-medium text-foreground">
              Reason <span className="text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id={`cancel-reason-${booking.id}`}
              name="reason"
              rows={2}
              maxLength={1000}
              className={textareaClass}
            />
          </ActionForm>
        </details>
      ) : lateNotice ? (
        <p className="border-t border-border pt-4 text-sm leading-relaxed text-muted-foreground">{lateNotice}</p>
      ) : null}
    </li>
  )
}

export function MyBookings({
  bookings,
  timeZone,
  cancellationCutoffHours,
  now,
}: {
  bookings: BookingRow[]
  timeZone: string
  cancellationCutoffHours: number
  now: number
}) {
  const upcoming = bookings.filter((b) => isUpcoming(b, now))
  const past = bookings.filter((b) => !isUpcoming(b, now)).reverse()
  const cutoffMs = cancellationCutoffHours * 3_600_000

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="upcoming-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="upcoming-heading" className="text-lg font-bold text-foreground">
            Upcoming sessions
          </h2>
          <Link
            href="/book"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
          >
            <CalendarPlus className="size-4" aria-hidden="true" />
            Book a call
          </Link>
        </div>
        {upcoming.length ? (
          <ul className="flex flex-col gap-3">
            {upcoming.map((booking) => {
              const tooLate =
                booking.status === 'confirmed' && Date.parse(booking.starts_at) - now < cutoffMs
              return (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  timeZone={timeZone}
                  cancellable={!tooLate}
                  lateNotice={
                    tooLate
                      ? `This session is less than ${cancellationCutoffHours} hours away, so it can't be cancelled online. Please contact us if you need to change it.`
                      : undefined
                  }
                />
              )
            })}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-border p-6 text-sm leading-relaxed text-muted-foreground">
            No sessions booked yet. Pick a time for a free strategy call and we&apos;ll confirm it.
          </p>
        )}
      </section>

      {past.length ? (
        <section aria-labelledby="history-heading" className="flex flex-col gap-4">
          <h2 id="history-heading" className="text-lg font-bold text-foreground">
            History
          </h2>
          <ul className="flex flex-col gap-3">
            {past.map((booking) => (
              <BookingCard key={booking.id} booking={booking} timeZone={timeZone} cancellable={false} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
