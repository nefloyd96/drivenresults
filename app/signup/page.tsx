import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/auth/auth-shell'
import { SignUpForm } from '@/components/auth/sign-up-form'
import { DEFAULT_SIGNED_IN_PATH } from '@/lib/auth/redirects'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Create your account | DRVN Results',
  description: 'Create a DRVN Results account to request and track strategy sessions.',
  robots: { index: false },
}

export default async function SignUpPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) redirect(DEFAULT_SIGNED_IN_PATH)

  return (
    <AuthShell
      title="Create your account"
      description="Request strategy sessions, follow their status and keep your details in one place."
      footer={
        <p>
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-semibold text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            Log in
          </Link>
        </p>
      }
    >
      <SignUpForm />
    </AuthShell>
  )
}
