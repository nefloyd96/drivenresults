import Link from 'next/link'
import { type AuditEntry, describeAudit } from '@/lib/admin/audit'
import type { PersonSummary } from '@/lib/admin/clients'

function personName(person: PersonSummary | { full_name: string | null; email: string } | null | undefined) {
  return person ? person.full_name?.trim() || person.email : null
}

export function AuditList({
  entries,
  people,
  timeZone,
  empty = 'No admin activity recorded yet.',
}: {
  entries: AuditEntry[]
  people: Record<string, PersonSummary>
  timeZone: string
  empty?: string
}) {
  if (entries.length === 0) {
    return <p className="text-sm leading-6 text-muted-foreground">{empty}</p>
  }

  const formatter = new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium', timeStyle: 'short' })

  return (
    <ul className="-my-3 flex flex-col divide-y divide-border">
      {entries.map((entry) => {
        const target = entry.entity_type === 'profile' && entry.entity_id ? people[entry.entity_id] : null
        const actor = personName(entry.actor) ?? 'System'

        return (
          <li key={entry.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">
                {describeAudit(entry)}
                {target && entry.entity_id ? (
                  <>
                    {' · '}
                    <Link
                      href={`/admin/clients/${entry.entity_id}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {personName(target)}
                    </Link>
                  </>
                ) : null}
              </p>
              <p className="text-xs leading-5 text-muted-foreground">By {actor}</p>
              {entry.reason ? (
                <p className="text-sm leading-6 text-pretty text-muted-foreground">
                  <span className="text-foreground">Reason:</span> {entry.reason}
                </p>
              ) : null}
            </div>
            <time
              dateTime={entry.created_at}
              className="shrink-0 text-xs leading-5 text-muted-foreground tabular-nums"
            >
              {formatter.format(new Date(entry.created_at))}
            </time>
          </li>
        )
      })}
    </ul>
  )
}
