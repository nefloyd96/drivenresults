export type AuditEntry = {
  id: number
  action: string
  entity_type: string
  entity_id: string | null
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  reason: string | null
  created_at: string
  actor: { id: string; full_name: string | null; email: string } | null
}

const ROLE_WORDS: Record<string, string> = { user: 'Member', client: 'Client', admin: 'Admin' }
const STATUS_WORDS: Record<string, string> = {
  active: 'Restored the account',
  rejected: 'Rejected the account',
  banned: 'Banned the account',
}
const TABLE_WORDS: Record<string, string> = {
  availability_rules: 'weekly hours',
  availability_exceptions: 'blocked time',
}
const OPERATION_WORDS: Record<string, string> = { insert: 'Added', update: 'Changed', delete: 'Removed' }

function word(map: Record<string, string>, value: unknown) {
  return typeof value === 'string' ? (map[value] ?? value) : 'unknown'
}

export function describeAudit(entry: AuditEntry) {
  const before = entry.old_values ?? {}
  const after = entry.new_values ?? {}

  switch (entry.action) {
    case 'role_change':
      return `Changed role from ${word(ROLE_WORDS, before.role)} to ${word(ROLE_WORDS, after.role)}`
    case 'status_change':
      return word(STATUS_WORDS, after.status)
    case 'role_and_status_change':
      return `${word(STATUS_WORDS, after.status)} and changed role to ${word(ROLE_WORDS, after.role)}`
    case 'settings_change':
      return 'Updated app settings'
    case 'insert':
    case 'update':
    case 'delete':
      return `${OPERATION_WORDS[entry.action]} ${TABLE_WORDS[entry.entity_type] ?? entry.entity_type.replace(/_/g, ' ')}`
    default:
      return entry.action.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
  }
}
