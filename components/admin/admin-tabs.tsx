import Link from 'next/link'
import { cn } from '@/lib/utils'

const tabs = [
  { href: '/admin', label: 'Bookings' },
  { href: '/admin/availability', label: 'Availability' },
  { href: '/admin/clients', label: 'Clients' },
  { href: '/admin/activity', label: 'Activity' },
] as const

export function AdminTabs({ current }: { current: (typeof tabs)[number]['href'] }) {
  return (
    <nav aria-label="Admin sections" className="border-b border-border">
      <ul className="-mb-px flex gap-6">
        {tabs.map((tab) => {
          const active = tab.href === current
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-11 items-center border-b-2 text-sm font-semibold transition-colors',
                  active
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
