'use client'

import { type ReactNode, useActionState } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { SubmitButton } from '@/components/auth/submit-button'
import { type ActionState, initialActionState } from '@/lib/booking/types'
import { cn } from '@/lib/utils'

export const fieldClass =
  'h-11 w-full rounded-lg border border-input bg-background/80 px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary'

export const textareaClass =
  'w-full rounded-lg border border-input bg-background/80 px-3.5 py-3 text-sm leading-relaxed text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary'

/** A form bound to a server action that reports its own errors and pending state. */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel,
  variant = 'primary',
  className,
  buttonClassName,
  showSuccess = false,
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>
  children?: ReactNode
  submitLabel: string
  pendingLabel: string
  variant?: 'primary' | 'outline'
  className?: string
  buttonClassName?: string
  showSuccess?: boolean
}) {
  const [state, formAction] = useActionState(action, initialActionState)

  return (
    <form action={formAction} className={cn('flex flex-col gap-3', className)}>
      {children}
      {state.status === 'error' && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      {showSuccess && state.status === 'success' && state.message ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}
      <SubmitButton variant={variant} pendingLabel={pendingLabel} className={buttonClassName}>
        {submitLabel}
      </SubmitButton>
    </form>
  )
}
