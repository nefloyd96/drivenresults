'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { PasswordField } from '@/components/auth/password-field'
import { ResendConfirmationForm } from '@/components/auth/resend-confirmation-form'
import { SubmitButton } from '@/components/auth/submit-button'
import { TextField } from '@/components/auth/text-field'
import { signIn } from '@/lib/auth/actions'
import { initialAuthFormState } from '@/lib/auth/types'

export function LoginForm({ next }: { next?: string }) {
  const [state, formAction] = useActionState(signIn, initialAuthFormState)
  const needsConfirmation = state.code === 'email_not_confirmed'
  const errors = state.fieldErrors ?? {}

  return (
    <div className="flex flex-col gap-6">
      <form action={formAction} className="flex flex-col gap-5">
        {state.status === 'error' && state.message && !needsConfirmation ? (
          <FormMessage tone="error">{state.message}</FormMessage>
        ) : null}

        {next ? <input type="hidden" name="next" value={next} /> : null}

        <TextField
          name="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={320}
          defaultValue={state.values?.email}
          errors={errors.email}
        />
        <PasswordField
          autoComplete="current-password"
          errors={errors.password}
          labelAction={
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
            >
              Forgot password?
            </Link>
          }
        />

        <SubmitButton pendingLabel="Logging in…">Log in</SubmitButton>
      </form>

      {needsConfirmation ? (
        <section
          aria-label="Confirm your email"
          className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
        >
          <FormMessage tone="info" className="border-0 bg-transparent p-0">
            {state.message}
          </FormMessage>
          <ResendConfirmationForm defaultEmail={state.values?.email} />
        </section>
      ) : null}
    </div>
  )
}
