import type { Metadata } from 'next'
import { BookingHeader } from '@/components/booking/booking-header'
import { SessionSummary } from '@/components/booking/session-summary'
import { type DayOption, SlotPicker } from '@/components/booking/slot-picker'
import {
  expireStalePendingBookings,
  getBookingCalendar,
  getBookingSettings,
  getPublicSessionTypes,
} from '@/lib/booking/data'
import { formatLongDate, formatTime, formatTimeRange, timeZoneLabel } from '@/lib/booking/format'
import { computeSlots, localDate } from '@/lib/booking/slots'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Book a Strategy Call | DRVN Results',
  description: 'Pick a time for a free strategy call with DRVN Results.',
}

const DAY_MS = 86_400_000

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function buildDays(slots: string[], durationMinutes: number, timeZone: string): DayOption[] {
  const byDay = new Map<string, DayOption>()
  for (const iso of slots) {
    const key = localDate(Date.parse(iso), timeZone)
    let day = byDay.get(key)
    if (!day) {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', day: 'numeric', month: 'short' })
        .formatToParts(new Date(iso))
      const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
      day = { key, weekday: part('weekday'), day: part('day'), month: part('month'), longLabel: formatLongDate(iso, timeZone), slots: [] }
      byDay.set(key, day)
    }
    const endIso = new Date(Date.parse(iso) + durationMinutes * 60_000).toISOString()
    day.slots.push({ iso, label: formatTime(iso, timeZone), rangeLabel: formatTimeRange(iso, endIso, timeZone) })
  }
  return [...byDay.values()]
}

export default async function BookPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const supabase = await createClient()
  await expireStalePendingBookings()

  const [
    {
      data: { user },
    },
    sessionTypes,
    settings,
  ] = await Promise.all([supabase.auth.getUser(), getPublicSessionTypes(supabase), getBookingSettings()])

  const profile = user
    ? (
        await supabase.from('profiles').select('timezone, status').eq('id', user.id).maybeSingle()
      ).data
    : null

  const sessionType = sessionTypes.find((type) => type.slug === first(params.type)) ?? sessionTypes[0]

  if (!sessionType) {
    return (
      <div className="min-h-screen bg-background">
        <BookingHeader signedIn={Boolean(user)} />
        <main className="mx-auto max-w-2xl px-5 py-20 text-center">
          <h1 className="text-3xl font-black tracking-tight text-foreground">Booking opens soon</h1>
          <p className="mt-4 text-muted-foreground">We&apos;re setting up our calendar. Please check back shortly.</p>
        </main>
      </div>
    )
  }

  const now = Date.now()
  const windowDays = sessionType.max_advance_days ?? settings.booking_window_days
  const calendar = await getBookingCalendar(
    supabase,
    sessionType.id,
    new Date(now),
    new Date(now + (windowDays + 2) * DAY_MS),
  )
  const slotDays = computeSlots({ calendar, sessionType, settings, now })

  const displayTimeZone = profile?.timezone || settings.business_timezone
  const days = buildDays(
    slotDays.flatMap((d) => d.slots),
    sessionType.duration_minutes,
    displayTimeZone,
  )

  const blockedReason =
    user && profile?.status !== 'active'
      ? "Your account can't send booking requests right now. Please contact us and we'll sort it out."
      : undefined

  return (
    <div className="min-h-screen bg-background">
      <BookingHeader signedIn={Boolean(user)} />
      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-10 px-5 py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:px-8 lg:py-20">
        <SessionSummary sessionType={sessionType} sessionTypes={sessionTypes} />
        <SlotPicker
          key={sessionType.id}
          sessionTypeId={sessionType.id}
          sessionSlug={sessionType.slug}
          days={days}
          timeZone={displayTimeZone}
          timeZoneLabel={timeZoneLabel(displayTimeZone, now)}
          signedIn={Boolean(user)}
          blockedReason={blockedReason}
          initialStart={first(params.start)}
        />
      </main>
    </div>
  )
}
