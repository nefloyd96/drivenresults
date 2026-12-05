import type { ReactNode } from 'react'
import { StatusBadge } from '@/components/booking/status-badge'
import type { BookingRow } from '@/lib/booking/data'
import { formatBookingWhen } from '@/lib/booking/format'
import { intakeRows } from '@/lib/booking/intake'

export type AdminBookingRow = BookingRow & {
  created_at: string
  user_id: string | null
  guest_name: string | null
  guest_email: string | null
  guest_company: string | null
  intake: unknown
  client: { full_name: string | null; email: string; company: string | null; phone: string | null } | null
}

export function AdminBookingCard({
  booking,
  timeZone,
  children,
}: {
  booking: AdminBookingRow
  timeZone: string
  children?: ReactNode
}) {
  const client = booking.client
  const isGuest = !booking.user_id && Boolean(booking.guest_email)
  const name = client?.full_name || booking.guest_name
  const email = client?.email ?? booking.guest_email
  const company = client?.company ?? booking.guest_company
  const intake = intakeRows(booking.intake)
  const reason =
    booking.status === 'rejected'
      ? booking.rejection_reason
      : booking.status === 'cancelled'
        ? booking.cancellation_reason
        : null

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-base font-bold text-foreground">
            {formatBookingWhen(booking.starts_at, booking.ends_at, timeZone)}
          </h3>
          <p className="text-sm text-muted-foreground">
            {booking.session_type?.name ?? 'Session'} ·{' '}
            <span className="font-mono text-xs">{booking.reference}</span>
          </p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div className="flex flex-col">
          <dt className="text-xs text-muted-foreground">{isGuest ? 'Guest (no account)' : 'Client'}</dt>
          <dd className="font-medium text-foreground">{name || 'No name given'}</dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">Email</dt>
          <dd className="truncate">
            {email ? (
              <a href={`mailto:${email}`} className="text-primary underline-offset-4 hover:underline">
                {email}
              </a>
            ) : (
              <span className="text-muted-foreground">Account deleted</span>
            )}
          </dd>
        </div>
        {company ? (
          <div className="flex flex-col">
            <dt className="text-xs text-muted-foreground">Company</dt>
            <dd className="text-foreground">{company}</dd>
          </div>
        ) : null}
        {client?.phone ? (
          <div className="flex flex-col">
            <dt className="text-xs text-muted-foreground">Phone</dt>
            <dd>
              <a href={`tel:${client.phone}`} className="text-foreground underline-offset-4 hover:underline">
                {client.phone}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>

      {booking.client_note ? (
        <blockquote className="whitespace-pre-line border-l-2 border-primary/50 pl-4 text-sm leading-relaxed text-muted-foreground">
          {booking.client_note}
        </blockquote>
      ) : null}

      {intake.length > 0 ? (
        <details className="rounded-xl border border-border bg-background/60 px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold text-foreground">Growth audit answers</summary>
          <dl className="mt-3 flex flex-col gap-3">
            {intake.map((row) => (
              <div key={row.label} className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{row.label}</dt>
                <dd className="whitespace-pre-line break-words leading-relaxed text-foreground">{row.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}

      {reason ? <p className="text-sm text-muted-foreground">Reason: {reason}</p> : null}

      {children ? <div className="flex flex-col gap-3 border-t border-border pt-4">{children}</div> : null}
    </li>
  )
}
