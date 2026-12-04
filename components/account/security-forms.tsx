'use client'

import { useActionState } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { PasswordField } from '@/components/auth/password-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { TextField } from '@/components/auth/text-field'
import { changeEmail, changePassword, signOutOtherDevices } from '@/lib/account/actions'
import { initialAuthFormState, type AuthFormState } from '@/lib/auth/types'

function StateMessage({ state }: { state: AuthFormState }) {
  if (!state.message || state.status === 'idle') return null
  return <FormMessage tone={state.status === 'error' ? 'error' : 'success'}>{state.message}</FormMessage>
}

export function ChangePasswordForm() {
  const [state, formAction] = useActionState(changePassword, initialAuthFormState)
  const errors = state.fieldErrors ?? {}

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <StateMessage state={state} />
      <PasswordField
        idPrefix="password-change"
        name="currentPassword"
        label="Current password"
        autoComplete="current-password"
        errors={errors.currentPassword}
      />
      <PasswordField
        idPrefix="password-change"
        name="password"
        label="New password"
        autoComplete="new-password"
        minLength={8}
        hint="At least 8 characters. A short phrase works well."
        errors={errors.password}
      />
      <SubmitButton pendingLabel="Changing password…" className="sm:w-fit">
        Change password
      </SubmitButton>
    </form>
  )
}

export function ChangeEmailForm() {
  const [state, formAction] = useActionState(changeEmail, initialAuthFormState)
  const errors = state.fieldErrors ?? {}

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <StateMessage state={state} />
      <TextField
        idPrefix="email-change"
        name="newEmail"
        label="New email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        maxLength={320}
        defaultValue={state.status === 'success' ? '' : state.values?.newEmail}
        errors={errors.newEmail}
      />
      <PasswordField
        idPrefix="email-change"
        name="currentPassword"
        label="Current password"
        autoComplete="current-password"
        errors={errors.currentPassword}
      />
      <SubmitButton variant="outline" pendingLabel="Sending link…" className="sm:w-fit">
        Change email
      </SubmitButton>
    </form>
  )
}

export function SignOutOthersForm() {
  const [state, formAction] = useActionState(signOutOtherDevices, initialAuthFormState)

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <StateMessage state={state} />
      <p className="text-sm leading-6 text-muted-foreground">
        Use this if you logged in on a shared computer or lost a device. You stay signed in here.
      </p>
      <SubmitButton variant="outline" pendingLabel="Logging out…" className="sm:w-fit">
        Log out other devices
      </SubmitButton>
    </form>
  )
}
