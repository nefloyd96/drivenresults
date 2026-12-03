// Pure slot calculation shared by the booking page and admin tools.
// Kept free of runtime imports so `node --test` can load it directly.
// The database re-checks every request, so this only decides what to show.

export type CalendarRule = {
  weekday: number
  start_time: string
  end_time: string
  effective_from: string | null
  effective_until: string | null
}

export type CalendarException = {
  kind: 'blocked' | 'extra_hours'
  starts_at: string
  ends_at: string
}

export type CalendarBusy = {
  starts_at: string
  ends_at: string
  session_type_id: string
  local_date: string
}

export type BookingCalendar = {
  rules: CalendarRule[]
  exceptions: CalendarException[]
  busy: CalendarBusy[]
}

export type SlotSessionType = {
  id: string
  duration_minutes: number
  buffer_before_minutes: number | null
  buffer_after_minutes: number | null
  min_notice_hours: number | null
  max_advance_days: number | null
  max_per_day: number | null
}

export type SlotSettings = {
  business_timezone: string
  slot_interval_minutes: number
  min_notice_hours: number
  booking_window_days: number
  default_buffer_before_minutes?: number
  default_buffer_after_minutes?: number
}

export type SlotDay = { date: string; slots: string[] }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(timeZone: string) {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(timeZone, formatter)
  }
  return formatter
}

function wallClock(instant: number, timeZone: string) {
  const parts: Record<string, number> = {}
  for (const part of formatterFor(timeZone).formatToParts(new Date(instant))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    minutes: (parts.hour % 24) * 60 + parts.minute,
    second: parts.second,
  }
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

/** Calendar date (YYYY-MM-DD) of an instant in the given time zone. */
export function localDate(instant: number, timeZone: string) {
  const { year, month, day } = wallClock(instant, timeZone)
  return `${year}-${pad(month)}-${pad(day)}`
}

/** Minutes after local midnight of an instant in the given time zone. */
export function localMinutes(instant: number, timeZone: string) {
  return wallClock(instant, timeZone).minutes
}

function offsetAt(instant: number, timeZone: string) {
  const { year, month, day, minutes, second } = wallClock(instant, timeZone)
  const asUtc = Date.UTC(year, month - 1, day, 0, minutes, second)
  return asUtc - Math.floor(instant / 1000) * 1000
}

/**
 * The instant at which the wall clock in `timeZone` reads `date` plus
 * `minutes`. Returns null for local times skipped by a DST change.
 */
export function zonedTimeToUtc(date: string, minutes: number, timeZone: string): number | null {
  const [year, month, day] = date.split('-').map(Number)
  const guess = Date.UTC(year, month - 1, day, 0, minutes)
  let instant = guess - offsetAt(guess, timeZone)
  instant = guess - offsetAt(instant, timeZone)

  const check = wallClock(instant, timeZone)
  const expectedDate = minutes >= 1440 ? addDays(date, 1) : date
  const expectedMinutes = minutes % 1440
  if (localDate(instant, timeZone) !== expectedDate || check.minutes !== expectedMinutes) return null
  return instant
}

export function addDays(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + days))
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`
}

export function weekdayOf(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/** Parses "HH:MM" (or "HH:MM:SS") into minutes; "24:00" is end of day. */
export function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + (minutes || 0)
}

export function minutesToTime(value: number) {
  return `${pad(Math.floor(value / 60))}:${pad(value % 60)}`
}

type Range = { start: number; end: number }

function overlaps(a: Range, b: Range) {
  return a.start < b.end && a.end > b.start
}

export function computeSlots({
  calendar,
  sessionType,
  settings,
  now,
}: {
  calendar: BookingCalendar
  sessionType: SlotSessionType
  settings: SlotSettings
  now: number
}): SlotDay[] {
  const timeZone = settings.business_timezone
  const durationMinutes = sessionType.duration_minutes
  const duration = durationMinutes * MINUTE
  const interval = Math.max(5, settings.slot_interval_minutes) * MINUTE
  const bufferBefore =
    (sessionType.buffer_before_minutes ?? settings.default_buffer_before_minutes ?? 0) * MINUTE
  const bufferAfter = (sessionType.buffer_after_minutes ?? settings.default_buffer_after_minutes ?? 0) * MINUTE
  const earliest = now + (sessionType.min_notice_hours ?? settings.min_notice_hours) * HOUR
  const latest = now + (sessionType.max_advance_days ?? settings.booking_window_days) * DAY

  const toRange = (item: { starts_at: string; ends_at: string }): Range => ({
    start: Date.parse(item.starts_at),
    end: Date.parse(item.ends_at),
  })
  const blocked = calendar.exceptions.filter((e) => e.kind === 'blocked').map(toRange)
  const extra = calendar.exceptions.filter((e) => e.kind === 'extra_hours').map(toRange)
  const busy = calendar.busy.map(toRange)

  const bookedPerDay = new Map<string, number>()
  for (const item of calendar.busy) {
    if (item.session_type_id !== sessionType.id) continue
    bookedPerDay.set(item.local_date, (bookedPerDay.get(item.local_date) ?? 0) + 1)
  }

  const days: SlotDay[] = []
  const lastDate = localDate(latest, timeZone)

  for (let date = localDate(earliest, timeZone); date <= lastDate; date = addDays(date, 1)) {
    if (sessionType.max_per_day && (bookedPerDay.get(date) ?? 0) >= sessionType.max_per_day) continue

    const candidates = new Set<number>()
    const weekday = weekdayOf(date)

    for (const rule of calendar.rules) {
      if (rule.weekday !== weekday) continue
      if (rule.effective_from && rule.effective_from > date) continue
      if (rule.effective_until && rule.effective_until < date) continue
      const start = timeToMinutes(rule.start_time)
      const end = timeToMinutes(rule.end_time)
      for (let minute = start; minute + durationMinutes <= end; minute += interval / MINUTE) {
        const instant = zonedTimeToUtc(date, minute, timeZone)
        if (instant !== null) candidates.add(instant)
      }
    }

    for (const window of extra) {
      for (let instant = window.start; instant + duration <= window.end; instant += interval) {
        if (localDate(instant, timeZone) === date) candidates.add(instant)
      }
    }

    const slots = [...candidates]
      .sort((a, b) => a - b)
      .filter((start) => {
        if (start < earliest || start > latest) return false
        const session = { start, end: start + duration }
        if (blocked.some((range) => overlaps(range, session))) return false
        const held = { start: start - bufferBefore, end: start + duration + bufferAfter }
        return !busy.some((range) => overlaps(range, held))
      })
      .map((instant) => new Date(instant).toISOString())

    if (slots.length > 0) days.push({ date, slots })
  }

  return days
}
