'use client'

import { ArrowUpRight, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function SubmitButton({
  children,
  pendingLabel,
  variant = 'primary',
  className,
}: {
  children: ReactNode
  pendingLabel: string
  variant?: 'primary' | 'outline'
  className?: string
}) {
  const { pending } = useFormStatus()

  return (
    <Button
      type="submit"
      disabled={pending}
      className={cn(
        'h-11 w-full gap-2 rounded-full px-6 text-sm font-bold',
        variant === 'primary' && 'hover:bg-primary/90',
        variant === 'outline' &&
          'border-border bg-transparent text-foreground hover:border-primary/60 hover:text-primary',
        className,
      )}
    >
      {pending ? (
        <>
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          {pendingLabel}
        </>
      ) : (
        <>
          {children}
          {variant === 'primary' ? <ArrowUpRight className="size-4" aria-hidden="true" /> : null}
        </>
      )}
    </Button>
  )
}
