import 'server-only'
import type { AccountProfile } from '@/lib/account/session'
import type { AuditEntry } from '@/lib/admin/audit'
import type { createClient } from '@/lib/supabase/server'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type ClientTab = 'clients' | 'members' | 'admins' | 'rejected' | 'banned'

export const CLIENT_TABS: { key: ClientTab; label: string }[] = [
  { key: 'clients', label: 'Clients' },
  { key: 'members', label: 'Members' },
  { key: 'admins', label: 'Admins' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'banned', label: 'Banned' },
]

const TAB_FILTERS: Record<ClientTab, { role?: AccountProfile['role']; status: AccountProfile['status'] }> = {
  clients: { role: 'client', status: 'active' },
  members: { role: 'user', status: 'active' },
  admins: { role: 'admin', status: 'active' },
  rejected: { status: 'rejected' },
  banned: { status: 'banned' },
}

export type ClientRow = Pick<AccountProfile, 'id' | 'email' | 'full_name' | 'company' | 'role' | 'status'> & {
  created_at: string
  last_sign_in_at: string | null
}

export type ClientDetail = ClientRow &
  Pick<AccountProfile, 'phone' | 'website' | 'timezone'> & {
    status_reason: string | null
    became_client_at: string | null
  }

const CLIENT_COLUMNS = 'id, email, full_name, company, role, status, created_at, last_sign_in_at'
const CLIENT_DETAIL_COLUMNS = `${CLIENT_COLUMNS}, phone, website, timezone, status_reason, became_client_at`

export const AUDIT_COLUMNS =
  'id, action, entity_type, entity_id, old_values, new_values, reason, created_at, actor:profiles!audit_log_actor_id_fkey(id, full_name, email)'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string) {
  return UUID_PATTERN.test(value)
}

export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export function parseTab(value: string | undefined): ClientTab {
  return CLIENT_TABS.some((tab) => tab.key === value) ? (value as ClientTab) : 'clients'
}

/** Keeps search text to characters that are safe inside a PostgREST filter value. */
export function sanitizeSearch(raw: string | undefined) {
  return (raw ?? '')
    .replace(/[^\p{L}\p{N}@._+\-' ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

export async function listClients(supabase: Supabase, tab: ClientTab, search: string) {
  const filter = TAB_FILTERS[tab]
  let query = supabase.from('profiles').select(CLIENT_COLUMNS).eq('status', filter.status)
  if (filter.role) query = query.eq('role', filter.role)
  if (search) {
    query = query.or(`email.ilike."*${search}*",full_name.ilike."*${search}*",company.ilike."*${search}*"`)
  }
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200)
  if (error) console.error('[admin] Could not load accounts:', error.message)
  return (data ?? []) as ClientRow[]
}

export async function countClientTabs(supabase: Supabase) {
  const entries = await Promise.all(
    CLIENT_TABS.map(async ({ key }) => {
      const filter = TAB_FILTERS[key]
      let query = supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('status', filter.status)
      if (filter.role) query = query.eq('role', filter.role)
      const { count } = await query
      return [key, count ?? 0] as const
    }),
  )
  return Object.fromEntries(entries) as Record<ClientTab, number>
}

export async function getClientDetail(supabase: Supabase, id: string) {
  const { data, error } = await supabase.from('profiles').select(CLIENT_DETAIL_COLUMNS).eq('id', id).maybeSingle()
  if (error) console.error('[admin] Could not load account:', error.message)
  return data as ClientDetail | null
}

export type PersonSummary = { full_name: string | null; email: string }

/** Names for the people that profile audit entries point at. */
export async function loadAuditPeople(supabase: Supabase, entries: AuditEntry[]) {
  const ids = [
    ...new Set(
      entries
        .filter((entry) => entry.entity_type === 'profile' && entry.entity_id && isUuid(entry.entity_id))
        .map((entry) => entry.entity_id as string),
    ),
  ]
  if (ids.length === 0) return {}
  const { data } = await supabase.from('profiles').select('id, full_name, email').in('id', ids)
  return Object.fromEntries((data ?? []).map((p) => [p.id, { full_name: p.full_name, email: p.email }])) as Record<
    string,
    PersonSummary
  >
}
