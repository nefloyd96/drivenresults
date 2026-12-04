import type { AccountProfile } from '@/lib/account/session'
import { ROLE_LABELS } from '@/lib/account/session'
import { cn } from '@/lib/utils'

const badge = 'inline-flex h-7 shrink-0 items-center rounded-full border px-3 text-xs font-semibold'

export function RoleBadge({ role }: { role: AccountProfile['role'] }) {
  return (
    <span
      className={cn(
        badge,
        role === 'admin' ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border text-foreground',
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  )
}

export function AccountStatusBadge({ status }: { status: AccountProfile['status'] }) {
  if (status === 'active') {
    return <span className={cn(badge, 'border-success/50 bg-success/10 text-success')}>Active</span>
  }
  return (
    <span
      className={cn(
        badge,
        status === 'banned'
          ? 'border-destructive bg-destructive text-background'
          : 'border-destructive/50 text-destructive',
      )}
    >
      {status === 'banned' ? 'Banned' : 'Rejected'}
    </span>
  )
}
