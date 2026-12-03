'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { PasswordField } from '@/components/auth/password-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { updatePassword } from '@/lib/auth/actions'
import { initialAuthFormState } from '@/lib/auth/types'

export function ResetPasswordForm({ email }: { email: string | null }) {
  const [state, formAction] = useActionState(updatePassword, initialAuthFormState)
  const hasFieldErrors = Boolean(state.fieldErrors && Object.keys(state.fieldErrors).length > 0)

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {state.status === 'error' && state.message ? (
        <FormMessage tone="error">
          {state.message}
          {hasFieldErrors ? null : (
            <>
              {' '}
              <Link href="/forgot-password" className="font-semibold underline underline-offset-4">
                Request a new link
              </Link>
            </>
          )}
        </FormMessage>
      ) : null}

      {email ? (
        <>
          {/* Lets password managers save the new password against the right account. */}
          <input type="hidden" name="username" autoComplete="username" value={email} />
          <p className="text-sm leading-6 text-muted-foreground">
            Setting a new password for <span className="font-semibold text-foreground">{email}</span>
          </p>
        </>
      ) : null}

      <PasswordField
        label="New password"
        autoComplete="new-password"
        minLength={8}
        hint="At least 8 characters. A short phrase works well."
        errors={state.fieldErrors?.password}
      />

      <SubmitButton pendingLabel="Saving…">Save new password</SubmitButton>
    </form>
  )
}
