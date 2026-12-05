'use client'

import Link from 'next/link'
import { CalendarX2, CircleCheck, ClipboardCheck } from 'lucide-react'
import { useActionState, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { FormMessage } from '@/components/auth/form-message'
import { SubmitButton } from '@/components/auth/submit-button'
import { TextField } from '@/components/auth/text-field'
import { requestBooking, requestGuestBooking } from '@/lib/booking/actions'
import { cleanIntake, INTAKE_STORAGE_KEY, type StoredIntake } from '@/lib/booking/intake'
import { initialActionState } from '@/lib/booking/types'
import { cn } from '@/lib/utils'

export type SlotOption = { iso: string; label: string; rangeLabel: string }

export type DayOption = {
  key: string
  weekday: string
  day: string
  month: string
  longLabel: string
  slots: SlotOption[]
}

const noSubscription = () => () => {}

function readStoredIntake() {
  try {
    return window.sessionStorage.getItem(INTAKE_STORAGE_KEY)
  } catch {
    return null
  }
}

function useStoredIntake() {
  const raw = useSyncExternalStore(noSubscription, readStoredIntake, () => null)
  const stored = useMemo<StoredIntake | null>(() => {
    if (!raw) return null
    try {
      const value = JSON.parse(raw)
      return value && typeof value === 'object' && !Array.isArray(value) ? (value as StoredIntake) : null
    } catch {
      return null
    }
  }, [raw])
  return { raw, stored, answers: useMemo(() => cleanIntake(stored), [stored]) }
}

const textareaClassName =
  'rounded-lg border border-input bg-background/80 px-3.5 py-3 text-sm leading-relaxed text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary'

export function SlotPicker({
  sessionTypeId,
  sessionSlug,
  days,
  timeZone,
  timeZoneLabel,
  signedIn,
  blockedReason,
  initialStart,
}: {
  sessionTypeId: string
  sessionSlug: string
  days: DayOption[]
  timeZone: string
  timeZoneLabel: string
  signedIn: boolean
  blockedReason?: string
  initialStart?: string
}) {
  const initialDay = days.find((d) => d.slots.some((s) => s.iso === initialStart))
  const [dayKey, setDayKey] = useState(initialDay?.key ?? days[0]?.key)
  const [slotIso, setSlotIso] = useState<string | null>(initialDay ? (initialStart ?? null) : null)
  const [state, formAction] = useActionState(signedIn ? requestBooking : requestGuestBooking, initialActionState)
  const intake = useStoredIntake()

  useEffect(() => {
    if (state.status !== 'success') return
    try {
      window.sessionStorage.removeItem(INTAKE_STORAGE_KEY)
    } catch {}
  }, [state.status])

  if (state.status === 'success') {
    return (
      <div className="flex flex-col items-start gap-5 rounded-2xl border border-success/40 bg-card p-6 sm:p-8">
        <CircleCheck className="size-8 text-success" aria-hidden="true" />
        <div>
          <h2 className="text-2xl font-black tracking-tight text-foreground">Request sent</h2>
          {signedIn ? (
            <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
              We&apos;ll review it and confirm. You can follow its status from your dashboard
              {state.reference ? (
                <>
                  {' '}
                  using reference <span className="font-mono font-semibold text-foreground">{state.reference}</span>
                </>
              ) : null}
              .
            </p>
          ) : (
            <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
              We sent a confirmation link to
              {state.email ? (
                <>
                  {' '}
                  <span className="font-semibold text-foreground">{state.email}</span>
                </>
              ) : (
                ' your email'
              )}
              . Open it to confirm your request
              {state.reference ? (
                <>
                  {' '}
                  (<span className="font-mono font-semibold text-foreground">{state.reference}</span>)
                </>
              ) : null}
              . The time isn&apos;t held and our team won&apos;t see it until you do. Can&apos;t find it? Check your
              spam folder.
            </p>
          )}
        </div>
        <Link
          href={signedIn ? '/dashboard' : '/'}
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
        >
          {signedIn ? 'Go to your dashboard' : 'Back to the home page'}
        </Link>
      </div>
    )
  }

  if (days.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 sm:p-8">
        <CalendarX2 className="size-7 text-primary" aria-hidden="true" />
        <h2 className="text-xl font-bold text-foreground">No open times right now</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Every slot in the booking window is taken. Please check back soon, or reach out and we&apos;ll find a
          time together.
        </p>
      </div>
    )
  }

  const day = days.find((d) => d.key === dayKey) ?? days[0]
  const slot = day.slots.find((s) => s.iso === slotIso) ?? null
  const returnPath = slot ? `/book?type=${sessionSlug}&start=${encodeURIComponent(slot.iso)}` : `/book?type=${sessionSlug}`
  const fieldErrors = state.status === 'error' ? state.fieldErrors : undefined

  return (
    <div className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold text-foreground">Choose a day</h2>
        <p className="text-xs text-muted-foreground">Times shown in {timeZoneLabel}</p>
      </div>

      <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" aria-label="Available days">
        {days.map((option) => {
          const selected = option.key === day.key
          return (
            <li key={option.key} className="shrink-0">
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`${option.longLabel}, ${option.slots.length} times available`}
                onClick={() => {
                  setDayKey(option.key)
                  setSlotIso(null)
                }}
                className={cn(
                  'flex w-16 flex-col items-center gap-1 rounded-xl border py-3 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:border-primary/60',
                )}
              >
                <span className={cn('text-xs font-semibold uppercase', selected ? '' : 'text-muted-foreground')}>
                  {option.weekday}
                </span>
                <span className="text-xl font-black leading-none">{option.day}</span>
                <span className={cn('text-xs', selected ? '' : 'text-muted-foreground')}>{option.month}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold text-foreground">{day.longLabel}</h3>
        <div role="group" aria-label={`Available times on ${day.longLabel}`} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {day.slots.map((option) => {
            const selected = option.iso === slotIso
            return (
              <button
                key={option.iso}
                type="button"
                aria-pressed={selected}
                onClick={() => setSlotIso(option.iso)}
                className={cn(
                  'h-11 rounded-lg border text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:border-primary/60 hover:text-primary',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {slot ? (
        <div className="flex flex-col gap-4 border-t border-border pt-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Your selection</p>
            <p className="mt-2 text-base font-semibold text-foreground">{day.longLabel}</p>
            <p className="text-sm text-muted-foreground">
              {slot.rangeLabel} · {timeZoneLabel}
            </p>
          </div>

          {blockedReason ? (
            <FormMessage tone="info">{blockedReason}</FormMessage>
          ) : (
            <form action={formAction} className="flex flex-col gap-4">
              <input type="hidden" name="sessionTypeId" value={sessionTypeId} />
              <input type="hidden" name="startsAt" value={slot.iso} />
              <input type="hidden" name="timezone" value={timeZone} />
              {intake.answers ? <input type="hidden" name="intake" value={JSON.stringify(intake.answers)} /> : null}

              {intake.answers ? (
                <p className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-3 text-sm leading-relaxed text-foreground">
                  <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  Your growth audit answers will be sent with this request.
                </p>
              ) : null}

              {!signedIn ? (
                <div key={intake.raw ?? 'blank'} className="flex flex-col gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      idPrefix="guest"
                      name="name"
                      label="Full name"
                      autoComplete="name"
                      required
                      maxLength={120}
                      defaultValue={intake.stored?.name ?? ''}
                      errors={fieldErrors?.name}
                    />
                    <TextField
                      idPrefix="guest"
                      name="email"
                      type="email"
                      label="Email"
                      autoComplete="email"
                      required
                      maxLength={254}
                      defaultValue={intake.stored?.email ?? ''}
                      errors={fieldErrors?.email}
                    />
                  </div>
                  <TextField
                    idPrefix="guest"
                    name="company"
                    label="Company"
                    optional
                    autoComplete="organization"
                    maxLength={160}
                    defaultValue={intake.stored?.company ?? ''}
                    errors={fieldErrors?.company}
                  />
                  <div className="absolute -left-[9999px] size-px overflow-hidden" aria-hidden="true">
                    <label htmlFor="guest-company-website">Leave this field empty</label>
                    <input id="guest-company-website" name="company_website" type="text" tabIndex={-1} autoComplete="off" />
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <label htmlFor="booking-note" className="text-sm font-medium text-foreground">
                  {intake.answers ? 'Anything else we should know?' : 'What would you like to cover?'}{' '}
                  <span className="text-muted-foreground">(optional)</span>
                </label>
                <textarea
                  id="booking-note"
                  name="note"
                  rows={3}
                  maxLength={2000}
                  className={textareaClassName}
                  placeholder="Your goals, current ad spend, anything we should know."
                />
              </div>
              {state.status === 'error' && state.message ? (
                <FormMessage tone="error">{state.message}</FormMessage>
              ) : null}
              <SubmitButton pendingLabel="Sending request">Request this time</SubmitButton>
              {!signedIn ? (
                <p className="text-center text-xs leading-5 text-muted-foreground">
                  No account needed. Already a client?{' '}
                  <Link
                    href={`/login?next=${encodeURIComponent(returnPath)}`}
                    className="font-semibold text-foreground underline-offset-4 hover:underline"
                  >
                    Log in
                  </Link>{' '}
                  to see it in your dashboard.
                </p>
              ) : null}
            </form>
          )}
        </div>
      ) : (
        <p className="border-t border-border pt-6 text-sm text-muted-foreground">Pick a time to continue.</p>
      )}
    </div>
  )
}
