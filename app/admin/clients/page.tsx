import type { Metadata } from 'next'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { AccountStatusBadge, RoleBadge } from '@/components/admin/account-badges'
import { AdminTabs } from '@/components/admin/admin-tabs'
import { fieldClass } from '@/components/booking/action-form'
import { displayName, getAccount, initials } from '@/lib/account/session'
import {
  CLIENT_TABS,
  type ClientRow,
  countClientTabs,
  firstParam,
  listClients,
  parseTab,
  sanitizeSearch,
} from '@/lib/admin/clients'
import { cn } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'Clients | Admin | DRVN Results',
  robots: { index: false },
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function tabHref(tab: string, search: string) {
  const params = new URLSearchParams({ tab })
  if (search) params.set('q', search)
  return `/admin/clients?${params.toString()}`
}

function ClientListItem({ row, formatter }: { row: ClientRow; formatter: Intl.DateTimeFormat }) {
  return (
    <li>
      <Link
        href={`/admin/clients/${row.id}`}
        className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-row sm:items-center sm:p-5"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold text-foreground"
          >
            {initials(row)}
          </span>
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-sm font-semibold text-foreground">{displayName(row)}</p>
            <p className="truncate text-sm text-muted-foreground">
              {row.full_name ? row.email : null}
              {row.full_name && row.company ? ' · ' : null}
              {row.company}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RoleBadge role={row.role} />
          {row.status !== 'active' ? <AccountStatusBadge status={row.status} /> : null}
        </div>
        <dl className="grid grid-cols-2 gap-4 text-xs sm:w-56">
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Joined</dt>
            <dd className="font-medium text-foreground tabular-nums">{formatter.format(new Date(row.created_at))}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Last sign-in</dt>
            <dd className="font-medium text-foreground tabular-nums">
              {row.last_sign_in_at ? formatter.format(new Date(row.last_sign_in_at)) : 'Never'}
            </dd>
          </div>
        </dl>
      </Link>
    </li>
  )
}

export default async function AdminClientsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const tab = parseTab(firstParam(params.tab))
  const search = sanitizeSearch(firstParam(params.q))
  const { supabase, profile } = await getAccount()

  const [rows, counts] = await Promise.all([listClients(supabase, tab, search), countClientTabs(supabase)])
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone: profile.timezone, dateStyle: 'medium' })
  const tabLabel = CLIENT_TABS.find((t) => t.key === tab)?.label.toLowerCase() ?? 'accounts'

  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Admin</p>
        <h1 className="text-3xl font-black tracking-[-0.04em] text-balance text-foreground sm:text-4xl">Clients</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Everyone with an account. Open a person to see their bookings and history, change their role, or reject,
          ban, and restore their account.
        </p>
      </div>

      <AdminTabs current="/admin/clients" />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Account groups" className="overflow-x-auto">
          <ul className="flex gap-2">
            {CLIENT_TABS.map((item) => {
              const active = item.key === tab
              return (
                <li key={item.key}>
                  <Link
                    href={tabHref(item.key, search)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors',
                      active
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                    <span className="tabular-nums opacity-70">{counts[item.key]}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <form action="/admin/clients" method="get" role="search" className="flex gap-2 lg:w-80">
          <input type="hidden" name="tab" value={tab} />
          <label htmlFor="client-search" className="sr-only">
            Search by name, email or company
          </label>
          <input
            id="client-search"
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Search name, email, company"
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

      {rows.length ? (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <ClientListItem key={row.id} row={row} formatter={formatter} />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
          {search ? `No ${tabLabel} match "${search}".` : `No ${tabLabel} yet.`}
        </p>
      )}
    </>
  )
}
