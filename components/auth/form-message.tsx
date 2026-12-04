import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const icons = { error: CircleAlert, success: CircleCheck, info: Info }

export function FormMessage({
  tone,
  children,
  className,
}: {
  tone: 'error' | 'success' | 'info'
  children: ReactNode
  className?: string
}) {
  const Icon = icons[tone]

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-6',
        tone === 'error' && 'border-destructive/40 bg-destructive/10 text-destructive',
        tone === 'success' && 'border-success/40 bg-success/10 text-foreground',
        tone === 'info' && 'border-border bg-card text-foreground',
        className,
      )}
    >
      <Icon
        className={cn(
          'mt-1 size-4 shrink-0',
          tone === 'success' && 'text-success',
          tone === 'info' && 'text-primary',
        )}
        aria-hidden="true"
      />
      <div>{children}</div>
    </div>
  )
}
