'use client'

import { useActionState } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { SubmitButton } from '@/components/auth/submit-button'
import { TextField } from '@/components/auth/text-field'
import { requestPasswordReset } from '@/lib/auth/actions'
import { initialAuthFormState } from '@/lib/auth/types'

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(requestPasswordReset, initialAuthFormState)
  const sent = state.status === 'success'

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {state.message ? (
        <FormMessage tone={sent ? 'success' : 'error'}>{state.message}</FormMessage>
      ) : null}

      <TextField
        name="email"
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        maxLength={320}
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />

      <SubmitButton variant={sent ? 'outline' : 'primary'} pendingLabel="Sending…">
        {sent ? 'Send another link' : 'Send reset link'}
      </SubmitButton>
    </form>
  )
}
