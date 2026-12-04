import { ArrowUpRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { ResetPasswordForm } from '@/components/auth/reset-password-form'
import { getRecoveryState } from '@/lib/auth/recovery'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Set a new password | DRVN Results',
  robots: { index: false },
}

const unavailable = {
  signed_out: {
    title: 'Open your reset link',
    description:
      "This page works from the link in your password reset email. If the link has expired or didn't open here, request a new one.",
  },
  not_recovery: {
    title: 'Use a fresh reset link',
    description:
      'Reset links work for one hour after you open them. Request a new one and open it from your email to set a new password.',
  },
}

export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const recovery = await getRecoveryState(supabase)

  if (recovery.status !== 'ready') {
    const content = unavailable[recovery.status]
    return (
      <AuthShell title={content.title} description={content.description}>
        <Link
          href="/forgot-password"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-fit"
        >
          Send a reset link
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Set a new password"
      description="Once it's saved, every device is signed out and you'll log in again with the new password."
    >
      <ResetPasswordForm email={recovery.email} />
    </AuthShell>
  )
}
