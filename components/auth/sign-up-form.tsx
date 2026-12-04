'use client'

import { useActionState, useSyncExternalStore } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { PasswordField } from '@/components/auth/password-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { TextField } from '@/components/auth/text-field'
import { signUp } from '@/lib/auth/actions'
import { initialAuthFormState } from '@/lib/auth/types'

const subscribeNever = () => () => {}
const getBrowserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const getServerTimeZone = () => ''

export function SignUpForm() {
  const [state, formAction] = useActionState(signUp, initialAuthFormState)
  const timeZone = useSyncExternalStore(subscribeNever, getBrowserTimeZone, getServerTimeZone)
  const errors = state.fieldErrors ?? {}

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {state.status === 'error' && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}

      <input type="hidden" name="timezone" value={timeZone} />

      <TextField
        name="fullName"
        label="Full name"
        autoComplete="name"
        required
        maxLength={120}
        defaultValue={state.values?.fullName}
        errors={errors.fullName}
      />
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
      <TextField
        name="company"
        label="Company"
        optional
        autoComplete="organization"
        maxLength={160}
        defaultValue={state.values?.company}
        errors={errors.company}
      />
      <PasswordField
        autoComplete="new-password"
        minLength={8}
        hint="At least 8 characters. A short phrase works well."
        errors={errors.password}
      />

      <SubmitButton pendingLabel="Creating account…">Create account</SubmitButton>
    </form>
  )
}
