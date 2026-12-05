import type { Metadata } from 'next'
import Link from 'next/link'
import { CircleCheck, MailWarning } from 'lucide-react'
import { BookingHeader } from '@/components/booking/booking-header'
import { GuestConfirmForm } from '@/components/booking/guest-confirm-form'
import { formatLongDate, formatTimeRange, timeZoneLabel } from '@/lib/booking/format'
import { hashGuestToken, isGuestToken } from '@/lib/booking/guest-token'
import { STATUS_LABELS, type BookingStatus } from '@/lib/booking/types'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata: Metadata = {
  title: 'Confirm your request | DRVN Results',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

type Lookup = {
  reference: string
  status: BookingStatus
  starts_at: string
  ends_at: string
  timezone_at_booking: string | null
  guest_name: string | null
  guest_verify_expires_at: string | null
  session_types: { name: string } | null
}

async function findRequest(token: string) {
  const { data } = await createAdminClient()
    .from('bookings')
    .select(
      'reference, status, starts_at, ends_at, timezone_at_booking, guest_name, guest_verify_expires_at, session_types(name)',
    )
    .eq('guest_verify_token_hash', hashGuestToken(token))
    .maybeSingle()
  return data as Lookup | null
}

const bookAgainLink = (
  <Link
    href="/book"
    className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
  >
    Pick a time again
  </Link>
)

function Notice({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 sm:p-8">
      <MailWarning className="size-7 text-primary" aria-hidden="true" />
      <h1 className="text-balance text-2xl font-black tracking-tight text-foreground">{title}</h1>
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{children}</p>
      {action}
    </div>
  )
}

export default async function ConfirmGuestBookingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { token: raw } = await searchParams
  const token = Array.isArray(raw) ? raw[0] : raw
  const request = isGuestToken(token) ? await findRequest(token) : null

  let content: React.ReactNode
  if (!request || !token) {
    content = (
      <Notice title="This link didn't work" action={bookAgainLink}>
        It may be incomplete, or the request was removed after its link expired. Copy the full link from your email,
        or pick a time again.
      </Notice>
    )
  } else if (request.status === 'unverified' && Date.parse(request.guest_verify_expires_at ?? '') <= Date.now()) {
    content = (
      <Notice title="This link has expired" action={bookAgainLink}>
        Your time wasn&apos;t held because the request wasn&apos;t confirmed in time. Pick a time again and confirm it
        from the new email.
      </Notice>
    )
  } else if (request.status !== 'unverified') {
    content = (
      <div className="flex flex-col items-start gap-4 rounded-2xl border border-success/40 bg-card p-6 sm:p-8">
        <CircleCheck className="size-8 text-success" aria-hidden="true" />
        <h1 className="text-2xl font-black tracking-tight text-foreground">Already confirmed</h1>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
          Request <span className="font-mono font-semibold text-foreground">{request.reference}</span> is{' '}
          <span className="font-semibold text-foreground">{STATUS_LABELS[request.status].toLowerCase()}</span>. To
          change it, reply to any email we sent you.
        </p>
      </div>
    )
  } else {
    const timeZone = request.timezone_at_booking || 'UTC'
    const firstName = request.guest_name?.trim().split(/\s+/)[0]
    content = (
      <div className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">One more step</p>
          <h1 className="mt-2 text-balance text-2xl font-black tracking-tight text-foreground">
            {firstName ? `Confirm your request, ${firstName}` : 'Confirm your request'}
          </h1>
          <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
            Confirming sends your request to our team and holds the time while we review it.
          </p>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 border-t border-border pt-5 text-sm">
          <dt className="text-muted-foreground">Session</dt>
          <dd className="font-semibold text-foreground">{request.session_types?.name ?? 'Strategy call'}</dd>
          <dt className="text-muted-foreground">When</dt>
          <dd className="text-foreground">
            {formatLongDate(request.starts_at, timeZone)}
            <br />
            {formatTimeRange(request.starts_at, request.ends_at, timeZone)} {timeZoneLabel(timeZone)}
          </dd>
          <dt className="text-muted-foreground">Reference</dt>
          <dd className="font-mono text-foreground">{request.reference}</dd>
        </dl>
        <GuestConfirmForm token={token} />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <BookingHeader signedIn={false} />
      <main className="mx-auto max-w-xl px-5 py-12 lg:py-20">{content}</main>
    </div>
  )
}
