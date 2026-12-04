import { type BookingStatus, STATUS_LABELS } from '@/lib/booking/types'
import { cn } from '@/lib/utils'

const TONES: Record<BookingStatus, string> = {
  unverified: 'border-border text-muted-foreground',
  pending: 'border-primary/50 bg-primary/10 text-primary',
  confirmed: 'border-success/50 bg-success/10 text-success',
  rejected: 'border-border text-muted-foreground',
  cancelled: 'border-border text-muted-foreground',
  completed: 'border-border text-foreground',
  no_show: 'border-destructive/40 bg-destructive/10 text-destructive',
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 shrink-0 items-center rounded-full border px-3 text-xs font-semibold',
        TONES[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  )
}
