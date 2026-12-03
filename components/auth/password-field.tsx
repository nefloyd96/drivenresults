'use client'

import { Eye, EyeOff } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FieldError, FieldHint, authInputClassName, fieldIds } from '@/components/auth/text-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export function PasswordField({
  name = 'password',
  label = 'Password',
  autoComplete,
  hint,
  errors,
  minLength,
  labelAction,
  idPrefix = 'field',
}: {
  idPrefix?: string
  name?: string
  label?: string
  autoComplete: 'current-password' | 'new-password'
  hint?: string
  errors?: string[]
  minLength?: number
  labelAction?: ReactNode
}) {
  const [visible, setVisible] = useState(false)
  const error = errors?.[0]
  const { id, hintId, errorId, describedBy } = fieldIds(idPrefix, name, Boolean(hint), Boolean(error))

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={id} className="text-foreground">
          {label}
        </Label>
        {labelAction}
      </div>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={minLength}
          maxLength={72}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(authInputClassName, 'pr-11')}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label="Show password"
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      <FieldError id={errorId} message={error} />
    </div>
  )
}
