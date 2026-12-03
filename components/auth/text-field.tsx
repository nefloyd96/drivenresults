import type { ComponentProps, ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export const authInputClassName = 'h-11 rounded-lg bg-background/80 px-3.5 text-sm'

export function fieldIds(idPrefix: string, name: string, hasHint: boolean, hasError: boolean) {
  const id = `${idPrefix}-${name}`
  const hintId = hasHint ? `${id}-hint` : undefined
  const errorId = hasError ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return { id, hintId, errorId, describedBy }
}

export function FieldHint({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="text-xs leading-5 text-muted-foreground">
      {children}
    </p>
  )
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="text-sm leading-5 text-destructive">
      {message}
    </p>
  )
}

export function TextField({
  name,
  label,
  hint,
  errors,
  optional,
  idPrefix = 'field',
  className,
  ...inputProps
}: Omit<ComponentProps<'input'>, 'id' | 'name'> & {
  name: string
  label: string
  hint?: string
  errors?: string[]
  optional?: boolean
  idPrefix?: string
}) {
  const error = errors?.[0]
  const { id, hintId, errorId, describedBy } = fieldIds(idPrefix, name, Boolean(hint), Boolean(error))

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="justify-between text-foreground">
        <span>{label}</span>
        {optional ? <span className="text-xs font-normal text-muted-foreground">Optional</span> : null}
      </Label>
      <Input
        key={String(inputProps.defaultValue ?? '')}
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(authInputClassName, className)}
        {...inputProps}
      />
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      <FieldError id={errorId} message={error} />
    </div>
  )
}
