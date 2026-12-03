import { ArrowLeft, CalendarClock, ListChecks, ShieldCheck } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { LOGO_URL } from '@/lib/brand'

const highlights = [
  {
    icon: CalendarClock,
    title: 'Book strategy sessions',
    text: 'Request a time that suits you, shown in your own time zone.',
  },
  {
    icon: ListChecks,
    title: 'Track every request',
    text: 'See when a session is pending, confirmed or rescheduled.',
  },
  {
    icon: ShieldCheck,
    title: 'Your details stay private',
    text: 'Only you and the DRVN Results team can see your account.',
  },
]

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="hidden border-r border-border bg-muted/80 lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <Link href="/" className="w-fit rounded-lg">
          <Image
            src={LOGO_URL}
            alt="DRVN Results home"
            width={128}
            height={64}
            className="h-14 w-auto object-contain"
            priority
          />
        </Link>

        <div className="flex max-w-md flex-col gap-10">
          <div className="flex flex-col gap-5">
            <p className="eyebrow">Client portal</p>
            <p className="text-5xl font-black leading-[1.02] tracking-[-0.05em] text-balance text-foreground">
              Your growth, <span className="gold-text">on the calendar.</span>
            </p>
          </div>
          <ul className="flex flex-col gap-6">
            {highlights.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold text-foreground">{title}</p>
                  <p className="text-sm leading-6 text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-muted-foreground">
          {'© '}
          {new Date().getFullYear()} DRVN Results
        </p>
      </aside>

      <main className="flex flex-1 flex-col">
        <header className="flex items-center px-5 py-5 sm:px-8">
          <Link href="/" className="rounded-lg lg:hidden">
            <Image
              src={LOGO_URL}
              alt="DRVN Results home"
              width={96}
              height={48}
              className="h-11 w-auto object-contain"
              priority
            />
          </Link>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:text-primary"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to site
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-16 pt-4 sm:px-8">
          <div className="flex w-full max-w-md flex-col gap-8">
            <div className="flex flex-col gap-3">
              <h1 className="text-3xl font-black leading-tight tracking-[-0.04em] text-balance text-foreground sm:text-4xl">
                {title}
              </h1>
              <p className="text-sm leading-6 text-pretty text-muted-foreground">{description}</p>
            </div>
            {children}
            {footer ? (
              <div className="border-t border-border pt-6 text-sm text-muted-foreground">{footer}</div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  )
}
