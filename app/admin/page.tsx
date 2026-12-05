import type { ReactNode } from 'react'
import { AdminBookingCard, type AdminBookingRow } from '@/components/admin/admin-booking-card'
import { AdminTabs } from '@/components/admin/admin-tabs'
import { ActionForm, textareaClass } from '@/components/booking/action-form'
import { getAccount } from '@/lib/account/session'
import { cancelBooking } from '@/lib/booking/actions'
import { approveBooking, rejectBooking, setBookingOutcome } from '@/lib/booking/admin-actions'
import { BOOKING_COLUMNS, expireStalePendingBookings, getBookingSettings } from '@/lib/booking/data'

const ADMIN_COLUMNS = `${BOOKING_COLUMNS}, created_at, user_id, guest_name, guest_email, guest_company, intake, client:profiles!bookings_user_id_fkey(full_name, email, company, phone)`

function Section({
  id,
  title,
  description,
  empty,
  children,
  count,
}: {
  id: string
  title: string
  description?: string
  empty: string
  count: number
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="flex items-center gap-3 text-lg font-bold text-foreground">
          {title}
          {count ? (
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary/10 px-2 text-xs font-bold text-primary">
              {count}
            </span>
          ) : null}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {count ? (
        <ul className="flex flex-col gap-3">{children}</ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  )
}

function ReasonField({ id, label, required = false }: { id: string; label: string; required?: boolean }) {
  return (
    <>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label} {required ? null : <span className="text-muted-foreground">(optional)</span>}
      </label>
      <textarea id={id} name="reason" rows={2} maxLength={1000} required={required} className={textareaClass} />
    </>
  )
}

export default async function AdminBookingsPage() {
  const { supabase, profile } = await getAccount()
  await expireStalePendingBookings()

  const since = new Date(Date.now() - 60 * 86_400_000).toISOString()
  const [{ data, error }, settings] = await Promise.all([
    supabase
      .from('bookings')
      .select(ADMIN_COLUMNS)
      .gte('starts_at', since)
      .neq('status', 'unverified')
      .order('starts_at', { ascending: true }),
    getBookingSettings(),
  ])
  if (error) console.error('[admin] Could not load bookings:', error.message)

  const bookings = (data ?? []) as unknown as AdminBookingRow[]
  const timeZone = profile.timezone || settings.business_timezone
  const now = Date.now()

  const pending = bookings.filter((b) => b.status === 'pending')
  const needsOutcome = bookings.filter((b) => b.status === 'confirmed' && Date.parse(b.starts_at) <= now)
  const upcoming = bookings.filter((b) => b.status === 'confirmed' && Date.parse(b.starts_at) > now)
  const recent = bookings
    .filter((b) => !['pending', 'confirmed'].includes(b.status))
    .reverse()
    .slice(0, 20)

  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Admin</p>
        <h1 className="text-3xl font-black tracking-[-0.04em] text-balance text-foreground sm:text-4xl">Bookings</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Review new requests, confirm or decline them, and record how each session went.
        </p>
      </div>

      <AdminTabs current="/admin" />

      <Section
        id="pending-heading"
        title="Requests to review"
        description={`Requests not answered within ${settings.pending_expiry_hours} hours expire and free up the slot.`}
        empty="No requests waiting. New ones will show up here."
        count={pending.length}
      >
        {pending.map((booking) => (
          <AdminBookingCard key={booking.id} booking={booking} timeZone={timeZone}>
            <ActionForm action={approveBooking} submitLabel="Confirm booking" pendingLabel="Confirming">
              <input type="hidden" name="bookingId" value={booking.id} />
            </ActionForm>
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-muted-foreground transition hover:text-primary">
                Decline request
              </summary>
              <ActionForm
                action={rejectBooking}
                submitLabel="Decline request"
                pendingLabel="Declining"
                variant="outline"
                className="mt-4"
              >
                <input type="hidden" name="bookingId" value={booking.id} />
                <ReasonField id={`reject-${booking.id}`} label="Reason shown to the client" required />
              </ActionForm>
            </details>
          </AdminBookingCard>
        ))}
      </Section>

      <Section
        id="outcome-heading"
        title="Record outcome"
        description="Sessions that have started. Mark how each one went."
        empty="Nothing to record right now."
        count={needsOutcome.length}
      >
        {needsOutcome.map((booking) => (
          <AdminBookingCard key={booking.id} booking={booking} timeZone={timeZone}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <ActionForm action={setBookingOutcome} submitLabel="Completed" pendingLabel="Saving" className="flex-1">
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="outcome" value="completed" />
              </ActionForm>
              <ActionForm
                action={setBookingOutcome}
                submitLabel="No-show"
                pendingLabel="Saving"
                variant="outline"
                className="flex-1"
              >
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="outcome" value="no_show" />
              </ActionForm>
            </div>
          </AdminBookingCard>
        ))}
      </Section>

      <Section
        id="upcoming-heading"
        title="Confirmed and upcoming"
        empty="No confirmed sessions coming up."
        count={upcoming.length}
      >
        {upcoming.map((booking) => (
          <AdminBookingCard key={booking.id} booking={booking} timeZone={timeZone}>
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-muted-foreground transition hover:text-primary">
                Cancel session
              </summary>
              <ActionForm
                action={cancelBooking}
                submitLabel="Cancel session"
                pendingLabel="Cancelling"
                variant="outline"
                className="mt-4"
              >
                <input type="hidden" name="bookingId" value={booking.id} />
                <ReasonField id={`cancel-${booking.id}`} label="Reason shown to the client" />
              </ActionForm>
            </details>
          </AdminBookingCard>
        ))}
      </Section>

      {recent.length ? (
        <Section id="recent-heading" title="Recent history" empty="" count={recent.length}>
          {recent.map((booking) => (
            <AdminBookingCard key={booking.id} booking={booking} timeZone={timeZone} />
          ))}
        </Section>
      ) : null}
    </>
  )
}
