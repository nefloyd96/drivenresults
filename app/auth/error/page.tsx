import { ArrowUpRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'

export const metadata: Metadata = {
  title: 'Link problem | DRVN Results',
  robots: { index: false },
}

const reasons = {
  expired: {
    title: 'This link has expired',
    description:
      'Email links only work for a limited time. Send yourself a new one and open it straight away.',
  },
  invalid: {
    title: "This link didn't work",
    description:
      'It may have been used already or opened in a different browser. If you just confirmed your email, try logging in.',
  },
}

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { reason } = await searchParams
  const content = reason === 'expired' ? reasons.expired : reasons.invalid

  return (
    <AuthShell title={content.title} description={content.description}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/login"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Log in
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
        <Link
          href="/signup/check-email"
          className="inline-flex h-11 items-center justify-center rounded-full border border-border px-6 text-sm font-bold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
        >
          Send a new link
        </Link>
      </div>
      <p className="text-sm leading-6 text-muted-foreground">
        Was this a password reset link?{' '}
        <Link
          href="/forgot-password"
          className="font-semibold text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
        >
          Request a new reset link
        </Link>
      </p>
    </AuthShell>
  )
}
