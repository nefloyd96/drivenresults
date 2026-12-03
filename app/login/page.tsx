import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/auth/auth-shell'
import { FormMessage } from '@/components/auth/form-message'
import { LoginForm } from '@/components/auth/login-form'
import { DEFAULT_SIGNED_IN_PATH, safeNextPath } from '@/lib/auth/redirects'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Log in | DRVN Results',
  description: 'Log in to your DRVN Results account to manage your strategy sessions.',
  robots: { index: false },
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const nextParam = firstValue(params.next)
  const next = nextParam ? safeNextPath(nextParam) : undefined
  const error = firstValue(params.error)
  const signedOut = firstValue(params.signed_out) === '1'
  const passwordReset = firstValue(params.password_reset) === '1'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) redirect(next ?? DEFAULT_SIGNED_IN_PATH)

  return (
    <AuthShell
      title="Welcome back"
      description="Log in to request sessions and see where each one stands."
      footer={
        <p>
          New to DRVN Results?{' '}
          <Link
            href="/signup"
            className="font-semibold text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            Create an account
          </Link>
        </p>
      }
    >
      {error === 'account_disabled' ? (
        <FormMessage tone="error">
          {"This account can't sign in. If you think this is a mistake, please contact us."}
        </FormMessage>
      ) : null}
      {signedOut ? <FormMessage tone="success">{"You've been logged out."}</FormMessage> : null}
      {passwordReset ? (
        <FormMessage tone="success">
          Password updated and every device signed out. Log in with your new password.
        </FormMessage>
      ) : null}
      <LoginForm next={next} />
    </AuthShell>
  )
}
