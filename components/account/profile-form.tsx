'use client'

import { ChevronDown, LocateFixed } from 'lucide-react'
import { useActionState, useRef, useState, useSyncExternalStore } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { SubmitButton } from '@/components/auth/submit-button'
import { FieldError, FieldHint, TextField, authInputClassName, fieldIds } from '@/components/auth/text-field'
import { Label } from '@/components/ui/label'
import { updateProfile } from '@/lib/account/actions'
import { formatTimeZoneLabel } from '@/lib/account/timezones'
import { initialAuthFormState } from '@/lib/auth/types'
import { cn } from '@/lib/utils'

export type ProfileValues = {
  fullName: string
  company: string
  phone: string
  website: string
  timezone: string
}

const subscribeNever = () => () => {}
const getBrowserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const getServerTimeZone = () => ''

export function ProfileForm({ profile, timeZones }: { profile: ProfileValues; timeZones: string[] }) {
  const [state, formAction] = useActionState(updateProfile, initialAuthFormState)
  const values = { ...profile, ...state.values }
  const errors = state.fieldErrors ?? {}

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {state.status === 'error' && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {state.status === 'success' && state.message ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}

      <TextField
        idPrefix="profile"
        name="fullName"
        label="Full name"
        autoComplete="name"
        required
        maxLength={120}
        defaultValue={values.fullName}
        errors={errors.fullName}
      />

      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="flex-1">
          <TextField
            idPrefix="profile"
            name="company"
            label="Company"
            optional
            autoComplete="organization"
            maxLength={160}
            defaultValue={values.company}
            errors={errors.company}
          />
        </div>
        <div className="flex-1">
          <TextField
            idPrefix="profile"
            name="phone"
            label="Phone"
            optional
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={40}
            defaultValue={values.phone}
            errors={errors.phone}
          />
        </div>
      </div>

      <TextField
        idPrefix="profile"
        name="website"
        label="Website"
        optional
        inputMode="url"
        autoComplete="url"
        placeholder="example.com"
        maxLength={300}
        defaultValue={values.website}
        errors={errors.website}
      />

      <TimeZoneField
        key={values.timezone}
        initialValue={values.timezone}
        timeZones={timeZones}
        errors={errors.timezone}
      />

      <SubmitButton pendingLabel="Saving…" className="sm:w-fit">
        Save profile
      </SubmitButton>
    </form>
  )
}

function TimeZoneField({
  initialValue,
  timeZones,
  errors,
}: {
  initialValue: string
  timeZones: string[]
  errors?: string[]
}) {
  // Uncontrolled so React's post-submit form reset restores the saved zone
  // instead of jumping to the first option.
  const selectRef = useRef<HTMLSelectElement>(null)
  const [value, setValue] = useState(initialValue)
  const deviceZone = useSyncExternalStore(subscribeNever, getBrowserTimeZone, getServerTimeZone)
  const options = timeZones.includes(initialValue) ? timeZones : [initialValue, ...timeZones]
  const canUseDeviceZone = Boolean(deviceZone) && deviceZone !== value && timeZones.includes(deviceZone)
  const error = errors?.[0]
  const { id, hintId, errorId, describedBy } = fieldIds('profile', 'timezone', true, Boolean(error))

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-foreground">
        Time zone
      </Label>
      <div className="relative">
        <select
          ref={selectRef}
          id={id}
          name="timezone"
          defaultValue={initialValue}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            authInputClassName,
            'w-full appearance-none border border-input pr-10 text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive',
          )}
        >
          {options.map((zone) => (
            <option key={zone} value={zone} className="bg-card text-foreground">
              {formatTimeZoneLabel(zone)}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <FieldHint id={hintId}>Session times are shown in this time zone.</FieldHint>
        {canUseDeviceZone ? (
          <button
            type="button"
            onClick={() => {
              if (selectRef.current) selectRef.current.value = deviceZone
              setValue(deviceZone)
            }}
            className="inline-flex items-center gap-1.5 rounded text-xs font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LocateFixed className="size-3.5" aria-hidden="true" />
            {`Use this device's (${formatTimeZoneLabel(deviceZone)})`}
          </button>
        ) : null}
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  )
}
