'use client'

import Link from 'next/link'
import { CircleCheck } from 'lucide-react'
import { useActionState } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { SubmitButton } from '@/components/auth/submit-button'
import { confirmGuestBooking } from '@/lib/booking/actions'
import { initialActionState } from '@/lib/booking/types'

export function GuestConfirmForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(confirmGuestBooking, initialActionState)

  if (state.status === 'success') {
    return (
      <div className="flex flex-col items-start gap-4" role="status">
        <CircleCheck className="size-8 text-success" aria-hidden="true" />
        <div>
          <h2 className="text-xl font-black tracking-tight text-foreground">Request confirmed</h2>
          <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
            Your time is held while our team reviews it. We&apos;ll email you once it&apos;s confirmed
            {state.reference ? (
              <>
                {' '}
                (reference <span className="font-mono font-semibold text-foreground">{state.reference}</span>)
              </>
            ) : null}
            .
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
        >
          Back to the home page
        </Link>
      </div>
    )
  }

  return (
    <form action={formAction} className="flex flex-col items-start gap-4">
      <input type="hidden" name="token" value={token} />
      {state.status === 'error' && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <SubmitButton pendingLabel="Confirming…">Confirm my request</SubmitButton>
    </form>
  )
}
