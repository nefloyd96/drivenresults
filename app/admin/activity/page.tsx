import type { Metadata } from 'next'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { LoginHistory, type LoginHistoryEvent } from '@/components/account/login-history'
import { AdminTabs } from '@/components/admin/admin-tabs'
import { AuditList } from '@/components/admin/audit-list'
import { fieldClass } from '@/components/booking/action-form'
import { getAccount } from '@/lib/account/session'
import type { AuditEntry } from '@/lib/admin/audit'
import { AUDIT_COLUMNS, firstParam, loadAuditPeople, sanitizeSearch } from '@/lib/admin/clients'
import { cn } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'Activity | Admin | DRVN Results',
  robots: { index: false },
}

const PAGE_SIZE = 50
const VIEWS = [
  { key: 'audit', label: 'Admin actions' },
  { key: 'logins', label: 'Sign-ins' },
] as const
type View = (typeof VIEWS)[number]['key']

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function href(view: View, search: string, page: number) {
  const params = new URLSearchParams({ view })
  if (search) params.set('q', search)
  if (page > 1) params.set('page', String(page))
  return `/admin/activity?${params.toString()}`
}

export default async function AdminActivityPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const view: View = firstParam(params.view) === 'logins' ? 'logins' : 'audit'
  const search = sanitizeSearch(firstParam(params.q))
  const page = Math.min(Math.max(Number.parseInt(firstParam(params.page) ?? '1', 10) || 1, 1), 200)
  const from = (page - 1) * PAGE_SIZE

  const { supabase, profile } = await getAccount()

  let audit: AuditEntry[] = []
  let logins: LoginHistoryEvent[] = []
  let hasMore = false

  if (view === 'audit') {
    let query = supabase.from('audit_log').select(AUDIT_COLUMNS)
    if (search) {
      query = query.or(`action.ilike."*${search}*",reason.ilike."*${search}*",entity_type.ilike."*${search}*"`)
    }
    const { data, error } = await query.order('created_at', { ascending: false }).range(from, from + PAGE_SIZE)
    if (error) console.error('[admin] Could not load audit log:', error.message)
    const rows = (data ?? []) as unknown as AuditEntry[]
    hasMore = rows.length > PAGE_SIZE
    audit = rows.slice(0, PAGE_SIZE)
  } else {
    let query = supabase.from('login_events').select('id, event_type, created_at, user_agent, city, country, email')
    if (search) query = query.ilike('email', `%${search}%`)
    const { data, error } = await query.order('created_at', { ascending: false }).range(from, from + PAGE_SIZE)
    if (error) console.error('[admin] Could not load login history:', error.message)
    const rows = (data ?? []) as LoginHistoryEvent[]
    hasMore = rows.length > PAGE_SIZE
    logins = rows.slice(0, PAGE_SIZE)
  }

  const people = view === 'audit' ? await loadAuditPeople(supabase, audit) : {}
  const placeholder = view === 'audit' ? 'Search action or reason' : 'Search by email'

  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Admin</p>
        <h1 className="text-3xl font-black tracking-[-0.04em] text-balance text-foreground sm:text-4xl">Activity</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Every admin action across the app, and every sign-in attempt, newest first.
        </p>
      </div>

      <AdminTabs current="/admin/activity" />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Activity type">
          <ul className="flex gap-2">
            {VIEWS.map((item) => {
              const active = item.key === view
              return (
                <li key={item.key}>
                  <Link
                    href={href(item.key, '', 1)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex h-9 items-center whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors',
                      active
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <form action="/admin/activity" method="get" role="search" className="flex gap-2 lg:w-80">
          <input type="hidden" name="view" value={view} />
          <label htmlFor="activity-search" className="sr-only">
            {placeholder}
          </label>
          <input
            id="activity-search"
            name="q"
            type="search"
            defaultValue={search}
            placeholder={placeholder}
            maxLength={80}
            className={fieldClass}
          />
          <button
            type="submit"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Search className="size-4" aria-hidden="true" />
            <span className="sr-only">Search</span>
          </button>
        </form>
      </div>

      <section aria-label={VIEWS.find((v) => v.key === view)?.label} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        {view === 'audit' ? (
          <AuditList
            entries={audit}
            people={people}
            timeZone={profile.timezone}
            empty={search ? `No admin actions match "${search}".` : undefined}
          />
        ) : (
          <LoginHistory events={logins} timeZone={profile.timezone} showEmail />
        )}
      </section>

      {page > 1 || hasMore ? (
        <nav aria-label="Pages" className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Link href={href(view, search, page - 1)} className="text-sm font-semibold text-primary hover:underline">
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-xs text-muted-foreground tabular-nums">Page {page}</span>
          {hasMore ? (
            <Link href={href(view, search, page + 1)} className="text-sm font-semibold text-primary hover:underline">
              Older
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  )
}
