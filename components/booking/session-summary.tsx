import Link from 'next/link'
import { Clock, Tag, Video } from 'lucide-react'
import type { PublicSessionType } from '@/lib/booking/data'
import { LOCATION_LABELS } from '@/lib/booking/types'
import { cn } from '@/lib/utils'

const steps = [
  'Pick a time that works for you.',
  'We review the request and confirm it.',
  'You get the meeting details before the call.',
]

export function SessionSummary({
  sessionType,
  sessionTypes,
}: {
  sessionType: PublicSessionType
  sessionTypes: PublicSessionType[]
}) {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="eyebrow">Book a session</p>
        <h1 className="mt-4 text-balance text-4xl font-black leading-[1.05] tracking-[-0.04em] text-foreground sm:text-5xl">
          {sessionType.name}
        </h1>
        {sessionType.short_description ? (
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            {sessionType.short_description}
          </p>
        ) : null}
      </div>

      {sessionTypes.length > 1 ? (
        <nav aria-label="Session types" className="flex flex-wrap gap-2">
          {sessionTypes.map((type) => (
            <Link
              key={type.id}
              href={`/book?type=${type.slug}`}
              aria-current={type.id === sessionType.id ? 'page' : undefined}
              className={cn(
                'rounded-full border px-4 py-2 text-sm font-semibold transition',
                type.id === sessionType.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground hover:border-primary/60 hover:text-primary',
              )}
            >
              {type.name}
            </Link>
          ))}
        </nav>
      ) : null}

      <ul className="flex flex-col gap-3 text-sm text-foreground">
        <li className="flex items-center gap-3">
          <Clock className="size-4 text-primary" aria-hidden="true" />
          {sessionType.duration_minutes} minutes
        </li>
        <li className="flex items-center gap-3">
          <Video className="size-4 text-primary" aria-hidden="true" />
          {LOCATION_LABELS[sessionType.location_type]}
        </li>
        {sessionType.price_note ? (
          <li className="flex items-center gap-3">
            <Tag className="size-4 text-primary" aria-hidden="true" />
            {sessionType.price_note}
          </li>
        ) : null}
      </ul>

      {sessionType.description ? (
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{sessionType.description}</p>
      ) : null}

      <div className="border-t border-border pt-6">
        <h2 className="text-sm font-bold text-foreground">How it works</h2>
        <ol className="mt-4 flex flex-col gap-3">
          {steps.map((step, index) => (
            <li key={step} className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/50 text-xs font-bold text-primary">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
