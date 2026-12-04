import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { ResendConfirmationForm } from '@/components/auth/resend-confirmation-form'

export const metadata: Metadata = {
  title: 'Check your email | DRVN Results',
  description: 'Confirm your email address to finish creating your DRVN Results account.',
  robots: { index: false },
}

const steps = [
  'Open the email from DRVN Results.',
  'Select "Confirm your email". Use this same browser so you are signed in straight away.',
  'You will land on your dashboard, ready to book.',
]

export default function CheckEmailPage() {
  return (
    <AuthShell
      title="Check your email"
      description="If this address doesn't already have an account, we've sent it a confirmation link."
      footer={
        <p>
          Already confirmed?{' '}
          <Link
            href="/login"
            className="font-semibold text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            Log in
          </Link>
        </p>
      }
    >
      <ol className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        {steps.map((step, index) => (
          <li key={step} className="flex gap-3 text-sm leading-6 text-foreground">
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-bold text-primary"
              aria-hidden="true"
            >
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      <section aria-labelledby="resend-heading" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="resend-heading" className="text-lg font-semibold text-foreground">
            {"Didn't get it?"}
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Check your spam or promotions folder. If the link has expired, send a new one.
          </p>
        </div>
        <ResendConfirmationForm />
      </section>
    </AuthShell>
  )
}
