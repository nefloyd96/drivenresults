'use client'

import { useActionState } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { SubmitButton } from '@/components/auth/submit-button'
import { TextField } from '@/components/auth/text-field'
import { resendConfirmation } from '@/lib/auth/actions'
import { initialAuthFormState } from '@/lib/auth/types'

export function ResendConfirmationForm({ defaultEmail }: { defaultEmail?: string }) {
  const [state, formAction] = useActionState(resendConfirmation, initialAuthFormState)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.message ? (
        <FormMessage tone={state.status === 'success' ? 'success' : 'error'}>{state.message}</FormMessage>
      ) : null}
      <TextField
        idPrefix="resend"
        name="email"
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        maxLength={320}
        defaultValue={state.values?.email ?? defaultEmail}
        errors={state.fieldErrors?.email}
      />
      <SubmitButton variant="outline" pendingLabel="Sending…">
        Resend confirmation email
      </SubmitButton>
    </form>
  )
}
