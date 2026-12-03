import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { LoginHistory, type LoginHistoryEvent } from '@/components/account/login-history'
import { AccountStatusBadge, RoleBadge } from '@/components/admin/account-badges'
import { AuditList } from '@/components/admin/audit-list'
import { ConfirmActionDialog } from '@/components/admin/confirm-action-dialog'
import { fieldClass } from '@/components/booking/action-form'
import { StatusBadge } from '@/components/booking/status-badge'
import { displayName, getAccount, ROLE_LABELS } from '@/lib/account/session'
import type { AuditEntry } from '@/lib/admin/audit'
import { setAccountStatus, setProfileRole } from '@/lib/admin/client-actions'
import { AUDIT_COLUMNS, type ClientDetail, getClientDetail, isUuid, loadAuditPeople } from '@/lib/admin/clients'
import { BOOKING_COLUMNS, type BookingRow } from '@/lib/booking/data'
import { formatBookingWhen } from '@/lib/booking/format'

export const metadata: Metadata = {
  title: 'Client | Admin | DRVN Results',
  robots: { index: false },
}

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 id={id} className="text-base font-bold text-foreground">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-medium text-foreground">{children}</dd>
    </div>
  )
}

function AccountActions({ person }: { person: ClientDetail }) {
  const name = displayName(person)
  const hidden = <input type="hidden" name="profileId" value={person.id} />
  const otherRoles = (Object.keys(ROLE_LABELS) as ClientDetail['role'][]).filter((role) => role !== person.role)

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      {person.status === 'active' ? (
        <ConfirmActionDialog
          action={setProfileRole}
          triggerLabel="Change role"
          title={`Change ${name}'s role`}
          description={`They are currently a ${ROLE_LABELS[person.role].toLowerCase()}. Admins can see and change everything in the app.`}
          confirmLabel="Change role"
          pendingLabel="Saving"
        >
          {hidden}
          <div className="flex flex-col gap-2">
            <label htmlFor={`role-${person.id}`} className="text-sm font-medium text-foreground">
              New role
            </label>
            <select id={`role-${person.id}`} name="role" className={fieldClass} defaultValue={otherRoles[0]}>
              {otherRoles.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </div>
        </ConfirmActionDialog>
      ) : null}

      {person.status === 'active' ? (
        <ConfirmActionDialog
          action={setAccountStatus}
          triggerLabel="Reject account"
          title={`Reject ${name}?`}
          description="They can still sign in and see their history, but can't request new sessions. Requests waiting for review are declined."
          confirmLabel="Reject account"
          pendingLabel="Rejecting"
          destructive
        >
          {hidden}
          <input type="hidden" name="status" value="rejected" />
        </ConfirmActionDialog>
      ) : null}

      {person.status !== 'banned' ? (
        <ConfirmActionDialog
          action={setAccountStatus}
          triggerLabel="Ban account"
          title={`Ban ${name}?`}
          description="They are signed out everywhere and can't sign in. Pending and upcoming sessions are cancelled. Use this for abuse or spam."
          confirmLabel="Ban account"
          pendingLabel="Banning"
          destructive
        >
          {hidden}
          <input type="hidden" name="status" value="banned" />
        </ConfirmActionDialog>
      ) : null}

      {person.status !== 'active' ? (
        <ConfirmActionDialog
          action={setAccountStatus}
          triggerLabel="Restore account"
          title={`Restore ${name}?`}
          description="They can sign in and request sessions again. Cancelled or declined bookings stay as they are."
          confirmLabel="Restore account"
          pendingLabel="Restoring"
        >
          {hidden}
          <input type="hidden" name="status" value="active" />
        </ConfirmActionDialog>
      ) : null}
    </div>
  )
}

export default async function AdminClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()

  const { supabase, profile: me } = await getAccount()
  const [person, bookingsResult, loginsResult, auditResult] = await Promise.all([
    getClientDetail(supabase, id),
    supabase.from('bookings').select(BOOKING_COLUMNS).eq('user_id', id).order('starts_at', { ascending: false }).limit(50),
    supabase
      .from('login_events')
      .select('id, event_type, created_at, user_agent, city, country')
      .eq('profile_id', id)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('audit_log')
      .select(AUDIT_COLUMNS)
      .or(`and(entity_type.eq.profile,entity_id.eq.${id}),actor_id.eq.${id}`)
      .order('created_at', { ascending: false })
      .limit(50),
  ])
  if (!person) notFound()

  const bookings = (bookingsResult.data ?? []) as unknown as BookingRow[]
  const logins = (loginsResult.data ?? []) as LoginHistoryEvent[]
  const audit = (auditResult.data ?? []) as unknown as AuditEntry[]
  const people = await loadAuditPeople(supabase, audit)
  const timeZone = me.timezone
  const dateFormatter = new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium' })
  const isSelf = person.id === me.id

  return (
    <>
      <div className="flex flex-col gap-4">
        <Link
          href="/admin/clients"
          className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All clients
        </Link>
        <div className="flex flex-col gap-3">
          <p className="eyebrow">Admin</p>
          <h1 className="text-3xl font-black tracking-[-0.04em] text-balance text-foreground sm:text-4xl">
            {displayName(person)}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <RoleBadge role={person.role} />
            <AccountStatusBadge status={person.status} />
          </div>
        </div>
      </div>

      {person.status !== 'active' && person.status_reason ? (
        <div className="flex flex-col gap-1 rounded-2xl border border-destructive/40 bg-destructive/10 p-5">
          <p className="text-sm font-semibold text-destructive">
            {person.status === 'banned' ? 'Banned' : 'Rejected'} · reason (admins only)
          </p>
          <p className="text-sm leading-6 text-pretty text-foreground">{person.status_reason}</p>
        </div>
      ) : null}

      <Panel id="details-heading" title="Details">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Email">
            <a href={`mailto:${person.email}`} className="text-primary underline-offset-4 hover:underline">
              {person.email}
            </a>
          </Detail>
          <Detail label="Company">{person.company || '—'}</Detail>
          <Detail label="Phone">{person.phone || '—'}</Detail>
          <Detail label="Website">{person.website || '—'}</Detail>
          <Detail label="Timezone">{person.timezone}</Detail>
          <Detail label="Joined">{dateFormatter.format(new Date(person.created_at))}</Detail>
          <Detail label="Became a client">
            {person.became_client_at ? dateFormatter.format(new Date(person.became_client_at)) : '—'}
          </Detail>
          <Detail label="Last sign-in">
            {person.last_sign_in_at ? dateFormatter.format(new Date(person.last_sign_in_at)) : 'Never'}
          </Detail>
        </dl>
      </Panel>

      <Panel id="actions-heading" title="Account actions">
        {isSelf ? (
          <p className="text-sm leading-6 text-muted-foreground">
            This is your account. Another admin has to change your role or status.
          </p>
        ) : (
          <AccountActions person={person} />
        )}
      </Panel>

      <Panel id="bookings-heading" title={`Bookings (${bookings.length})`}>
        {bookings.length ? (
          <ul className="-my-3 flex flex-col divide-y divide-border">
            {bookings.map((booking) => (
              <li key={booking.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-sm font-semibold text-foreground">
                    {formatBookingWhen(booking.starts_at, booking.ends_at, timeZone)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {booking.session_type?.name ?? 'Session'} ·{' '}
                    <span className="font-mono">{booking.reference}</span>
                  </p>
                </div>
                <StatusBadge status={booking.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm leading-6 text-muted-foreground">No bookings yet.</p>
        )}
      </Panel>

      <Panel id="logins-heading" title="Login history">
        <LoginHistory events={logins} timeZone={timeZone} />
      </Panel>

      <Panel id="audit-heading" title="Audit trail">
        <AuditList
          entries={audit}
          people={people}
          timeZone={timeZone}
          empty="No role or status changes, and no admin actions by this person."
        />
      </Panel>
    </>
  )
}
