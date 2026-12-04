import { AdminTabs } from '@/components/admin/admin-tabs'
import { ActionForm, fieldClass } from '@/components/booking/action-form'
import { getAccount } from '@/lib/account/session'
import { addBlockedTime, addWeeklyHours, deleteBlockedTime, deleteWeeklyHours } from '@/lib/booking/admin-actions'
import { getBookingSettings } from '@/lib/booking/data'
import { formatClock, formatLongDate, formatTime, timeZoneLabel } from '@/lib/booking/format'
import { localDate } from '@/lib/booking/slots'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

type Rule = { id: string; weekday: number; start_time: string; end_time: string }
type Blocked = { id: string; starts_at: string; ends_at: string; reason: string | null }

function describeBlocked(block: Blocked, timeZone: string) {
  const start = Date.parse(block.starts_at)
  const end = Date.parse(block.ends_at)
  const startsAtMidnight = formatTime(block.starts_at, timeZone) === '12:00 AM'
  const endsAtMidnight = formatTime(block.ends_at, timeZone) === '12:00 AM'

  if (startsAtMidnight && endsAtMidnight) {
    const lastDay = new Date(end - 1).toISOString()
    const first = formatLongDate(block.starts_at, timeZone)
    return localDate(start, timeZone) === localDate(end - 1, timeZone)
      ? `${first}, all day`
      : `${first} to ${formatLongDate(lastDay, timeZone)}`
  }
  const sameDay = localDate(start, timeZone) === localDate(end, timeZone)
  return sameDay
    ? `${formatLongDate(block.starts_at, timeZone)}, ${formatTime(block.starts_at, timeZone)} – ${formatTime(block.ends_at, timeZone)}`
    : `${formatLongDate(block.starts_at, timeZone)} ${formatTime(block.starts_at, timeZone)} to ${formatLongDate(block.ends_at, timeZone)} ${formatTime(block.ends_at, timeZone)}`
}

export default async function AvailabilityPage() {
  const { supabase } = await getAccount()
  const settings = await getBookingSettings()
  const timeZone = settings.business_timezone

  const [rulesResult, blockedResult] = await Promise.all([
    supabase
      .from('availability_rules')
      .select('id, weekday, start_time, end_time')
      .eq('is_active', true)
      .is('session_type_id', null)
      .order('weekday')
      .order('start_time'),
    supabase
      .from('availability_exceptions')
      .select('id, starts_at, ends_at, reason')
      .eq('kind', 'blocked')
      .gt('ends_at', new Date().toISOString())
      .order('starts_at'),
  ])
  if (rulesResult.error) console.error('[admin] Could not load hours:', rulesResult.error.message)
  if (blockedResult.error) console.error('[admin] Could not load blocked time:', blockedResult.error.message)

  const rules = (rulesResult.data ?? []) as Rule[]
  const blocked = (blockedResult.data ?? []) as Blocked[]
  const zoneLabel = timeZoneLabel(timeZone)

  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Admin</p>
        <h1 className="text-3xl font-black tracking-[-0.04em] text-balance text-foreground sm:text-4xl">
          Availability
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Set the weekly hours clients can book, and block out days you&apos;re away. All times are in {zoneLabel}.
        </p>
      </div>

      <AdminTabs current="/admin/availability" />

      <section aria-labelledby="weekly-heading" className="flex flex-col gap-5">
        <h2 id="weekly-heading" className="text-lg font-bold text-foreground">
          Weekly hours
        </h2>

        <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card">
          {WEEKDAYS.map((name, weekday) => {
            const dayRules = rules.filter((rule) => rule.weekday === weekday)
            return (
              <li key={name} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
                <span className="w-28 shrink-0 text-sm font-semibold text-foreground">{name}</span>
                {dayRules.length ? (
                  <ul className="flex flex-wrap gap-2">
                    {dayRules.map((rule) => (
                      <li
                        key={rule.id}
                        className="flex items-center gap-1 rounded-full border border-border bg-background py-1 pl-3 pr-1 text-sm text-foreground"
                      >
                        {formatClock(rule.start_time)} – {formatClock(rule.end_time)}
                        <ActionForm
                          action={deleteWeeklyHours}
                          submitLabel="Remove"
                          pendingLabel="Removing"
                          variant="outline"
                          className="gap-0"
                          buttonClassName="h-7 w-auto border-transparent px-2.5 text-xs font-medium text-muted-foreground hover:text-destructive"
                        >
                          <input type="hidden" name="ruleId" value={rule.id} />
                        </ActionForm>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-sm text-muted-foreground">Unavailable</span>
                )}
              </li>
            )
          })}
        </ul>

        <ActionForm
          action={addWeeklyHours}
          submitLabel="Add hours"
          pendingLabel="Adding"
          showSuccess
          className="rounded-2xl border border-border bg-card p-5 sm:p-6"
          buttonClassName="sm:w-auto sm:self-start"
        >
          <h3 className="text-sm font-bold text-foreground">Add a block of hours</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <label htmlFor="weekday" className="text-sm font-medium text-foreground">
                Day
              </label>
              <select id="weekday" name="weekday" defaultValue="1" className={fieldClass}>
                {WEEKDAYS.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="start" className="text-sm font-medium text-foreground">
                From
              </label>
              <input id="start" name="start" type="time" defaultValue="09:00" required className={fieldClass} />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="end" className="text-sm font-medium text-foreground">
                To
              </label>
              <input id="end" name="end" type="time" defaultValue="17:00" required className={fieldClass} />
            </div>
          </div>
        </ActionForm>
      </section>

      <section aria-labelledby="blocked-heading" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 id="blocked-heading" className="text-lg font-bold text-foreground">
            Blocked time
          </h2>
          <p className="text-sm text-muted-foreground">
            Holidays, travel or anything else. Existing bookings are not affected.
          </p>
        </div>

        {blocked.length ? (
          <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card">
            {blocked.map((block) => (
              <li key={block.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-semibold text-foreground">{describeBlocked(block, timeZone)}</span>
                  {block.reason ? <span className="text-sm text-muted-foreground">{block.reason}</span> : null}
                </div>
                <ActionForm
                  action={deleteBlockedTime}
                  submitLabel="Remove"
                  pendingLabel="Removing"
                  variant="outline"
                  buttonClassName="h-9 sm:w-auto"
                >
                  <input type="hidden" name="exceptionId" value={block.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
            No upcoming blocked time.
          </p>
        )}

        <ActionForm
          action={addBlockedTime}
          submitLabel="Block this time"
          pendingLabel="Blocking"
          showSuccess
          className="rounded-2xl border border-border bg-card p-5 sm:p-6"
          buttonClassName="sm:w-auto sm:self-start"
        >
          <h3 className="text-sm font-bold text-foreground">Block time off</h3>
          <p className="text-sm text-muted-foreground">Leave the times empty to block whole days.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="startDate" className="text-sm font-medium text-foreground">
                First day
              </label>
              <input id="startDate" name="startDate" type="date" required className={fieldClass} />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="endDate" className="text-sm font-medium text-foreground">
                Last day <span className="text-muted-foreground">(optional)</span>
              </label>
              <input id="endDate" name="endDate" type="date" className={fieldClass} />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="startTime" className="text-sm font-medium text-foreground">
                From <span className="text-muted-foreground">(optional)</span>
              </label>
              <input id="startTime" name="startTime" type="time" className={fieldClass} />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="endTime" className="text-sm font-medium text-foreground">
                To <span className="text-muted-foreground">(optional)</span>
              </label>
              <input id="endTime" name="endTime" type="time" className={fieldClass} />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="blockReason" className="text-sm font-medium text-foreground">
              Note <span className="text-muted-foreground">(only admins see this)</span>
            </label>
            <input id="blockReason" name="reason" maxLength={300} className={fieldClass} placeholder="Out of office" />
          </div>
        </ActionForm>
      </section>
    </>
  )
}
