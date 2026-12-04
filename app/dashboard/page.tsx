import { ArrowUpRight, ShieldCheck, UserRound } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getAccount } from '@/lib/account/session'

export const metadata: Metadata = {
  title: 'Dashboard | DRVN Results',
  robots: { index: false },
}

const shortcuts = [
  {
    href: '/account/profile',
    icon: UserRound,
    title: 'Profile',
    text: 'Your name, company, contact details and time zone.',
  },
  {
    href: '/account/security',
    icon: ShieldCheck,
    title: 'Security',
    text: 'Password, email address and recent sign-ins.',
  },
]

export default async function DashboardPage() {
  const { profile } = await getAccount()
  const firstName = profile.full_name?.split(' ')[0]

  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Overview</p>
        <h1 className="text-3xl font-black tracking-[-0.04em] text-balance text-foreground sm:text-4xl">
          {firstName ? `Welcome, ${firstName}.` : 'Welcome.'}
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Booking and tracking sessions will appear here soon. In the meantime, keep your details up to date.
        </p>
      </div>

      <ul className="flex flex-col gap-4 sm:flex-row">
        {shortcuts.map(({ href, icon: Icon, title, text }) => (
          <li key={href} className="flex-1">
            <Link
              href={href}
              className="group flex h-full items-start gap-4 rounded-2xl border border-border bg-card p-5 outline-none transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="flex flex-1 flex-col gap-1">
                <span className="text-sm font-semibold text-foreground">{title}</span>
                <span className="text-sm leading-6 text-muted-foreground">{text}</span>
              </span>
              <ArrowUpRight
                className="size-4 text-muted-foreground transition-colors group-hover:text-primary"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
