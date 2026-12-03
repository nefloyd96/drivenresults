'use client'

import { type ReactNode, useActionState, useId, useRef } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { SubmitButton } from '@/components/auth/submit-button'
import { textareaClass } from '@/components/booking/action-form'
import { type ActionState, initialActionState } from '@/lib/booking/types'
import { cn } from '@/lib/utils'

type Action = (previous: ActionState, formData: FormData) => Promise<ActionState>

const secondaryButton =
  'inline-flex h-11 items-center justify-center rounded-full border border-border px-6 text-sm font-semibold text-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** Opens a modal that asks for a reason before running an important admin action. */
export function ConfirmActionDialog({
  action,
  triggerLabel,
  title,
  description,
  confirmLabel,
  pendingLabel,
  reasonLabel = 'Reason (only admins see this)',
  destructive = false,
  children,
}: {
  action: Action
  triggerLabel: string
  title: string
  description: ReactNode
  confirmLabel: string
  pendingLabel: string
  reasonLabel?: string
  destructive?: boolean
  children?: ReactNode
}) {
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const [state, formAction] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await action(previous, formData)
    if (result.status === 'success') {
      formRef.current?.reset()
      dialogRef.current?.close()
    }
    return result
  }, initialActionState)

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className={cn(
          secondaryButton,
          'h-10 px-5',
          destructive && 'border-destructive/50 text-destructive hover:border-destructive hover:bg-destructive/10 hover:text-destructive',
        )}
      >
        {triggerLabel}
      </button>

      <p aria-live="polite" className="sr-only">
        {state.status === 'success' ? state.message : ''}
      </p>

      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        className="m-auto w-full max-w-md rounded-2xl border border-border bg-card p-0 text-card-foreground backdrop:bg-background/80 backdrop:backdrop-blur-sm"
      >
        <form ref={formRef} action={formAction} className="flex flex-col gap-4 p-6">
          <div className="flex flex-col gap-2">
            <h2 id={`${id}-title`} className="text-lg font-bold text-foreground text-balance">
              {title}
            </h2>
            <div id={`${id}-description`} className="text-sm leading-6 text-muted-foreground">
              {description}
            </div>
          </div>

          {children}

          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-reason`} className="text-sm font-medium text-foreground">
              {reasonLabel}
            </label>
            <textarea
              id={`${id}-reason`}
              name="reason"
              rows={3}
              maxLength={1000}
              required
              className={textareaClass}
            />
          </div>

          {state.status === 'error' && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => dialogRef.current?.close()} className={secondaryButton}>
              Cancel
            </button>
            <SubmitButton
              pendingLabel={pendingLabel}
              className={cn('sm:w-auto', destructive && 'bg-destructive text-background hover:bg-destructive/90')}
            >
              {confirmLabel}
            </SubmitButton>
          </div>
        </form>
      </dialog>
    </div>
  )
}
