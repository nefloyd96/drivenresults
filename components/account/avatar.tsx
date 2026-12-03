import { initials, type AccountProfile } from '@/lib/account/session'
import { cn } from '@/lib/utils'

export function Avatar({
  profile,
  size = 'sm',
}: {
  profile: Pick<AccountProfile, 'full_name' | 'email'>
  size?: 'sm' | 'lg'
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-primary font-black tracking-tight text-primary-foreground',
        size === 'sm' ? 'size-9 text-xs' : 'size-16 text-xl',
      )}
    >
      {initials(profile)}
    </span>
  )
}
