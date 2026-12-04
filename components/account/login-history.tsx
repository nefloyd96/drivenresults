import { KeyRound, LogIn, LogOut, Mail, ShieldAlert, type LucideIcon } from 'lucide-react'
import { describeDevice, describeLocation } from '@/lib/account/device'
import type { LoginEventType } from '@/lib/auth/login-events'
import { cn } from '@/lib/utils'

export type LoginHistoryEvent = {
  id: number
  event_type: LoginEventType
  created_at: string
  user_agent: string | null
  city: string | null
  country: string | null
  email?: string | null
}

const EVENT_DETAILS: Record<LoginEventType, { label: string; icon: LucideIcon; warning?: boolean }> = {
  sign_in: { label: 'Signed in', icon: LogIn },
  sign_in_failed: { label: 'Failed sign-in attempt', icon: ShieldAlert, warning: true },
  sign_out: { label: 'Signed out', icon: LogOut },
  password_reset_requested: { label: 'Password reset requested', icon: KeyRound },
  password_changed: { label: 'Password changed', icon: KeyRound },
  email_changed: { label: 'Email changed', icon: Mail },
}

export function LoginHistory({
  events,
  timeZone,
  showEmail = false,
}: {
  events: LoginHistoryEvent[]
  timeZone: string
  showEmail?: boolean
}) {
  if (events.length === 0) {
    return <p className="text-sm leading-6 text-muted-foreground">No sign-in activity recorded yet.</p>
  }

  const formatter = new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium', timeStyle: 'short' })

  return (
    <ul className="-my-3 flex flex-col divide-y divide-border">
      {events.map((event) => {
        const details = EVENT_DETAILS[event.event_type] ?? { label: event.event_type, icon: LogIn }
        const Icon = details.icon
        const location = describeLocation(event.city, event.country)

        return (
          <li key={event.id} className="flex items-start gap-4 py-3">
            <span
              className={cn(
                'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full',
                details.warning ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p
                  className={cn(
                    'text-sm font-semibold',
                    details.warning ? 'text-destructive' : 'text-foreground',
                  )}
                >
                  {details.label}
                </p>
                <p className="truncate text-xs leading-5 text-muted-foreground">
                  {[showEmail ? event.email : null, describeDevice(event.user_agent), location]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <time
                dateTime={event.created_at}
                className="shrink-0 text-xs leading-5 text-muted-foreground tabular-nums"
              >
                {formatter.format(new Date(event.created_at))}
              </time>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
