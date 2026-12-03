const LOCALE = 'en-US'

function format(iso: string | number, timeZone: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(LOCALE, { timeZone, ...options }).format(new Date(iso))
}

export function formatTime(iso: string, timeZone: string) {
  return format(iso, timeZone, { hour: 'numeric', minute: '2-digit' })
}

export function formatShortDate(iso: string, timeZone: string) {
  return format(iso, timeZone, { weekday: 'short', month: 'short', day: 'numeric' })
}

export function formatLongDate(iso: string, timeZone: string) {
  return format(iso, timeZone, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

export function formatTimeRange(startIso: string, endIso: string, timeZone: string) {
  return `${formatTime(startIso, timeZone)} – ${formatTime(endIso, timeZone)}`
}

/** "Central Time" style label for a time zone. */
export function timeZoneLabel(timeZone: string, at: number = Date.now()) {
  const part = new Intl.DateTimeFormat(LOCALE, { timeZone, timeZoneName: 'longGeneric' })
    .formatToParts(new Date(at))
    .find((p) => p.type === 'timeZoneName')
  return part?.value ?? timeZone.replace(/_/g, ' ')
}

/** "CT" style abbreviation for a time zone. */
export function timeZoneAbbreviation(timeZone: string, at: number = Date.now()) {
  const part = new Intl.DateTimeFormat(LOCALE, { timeZone, timeZoneName: 'short' })
    .formatToParts(new Date(at))
    .find((p) => p.type === 'timeZoneName')
  return part?.value ?? ''
}

/** "13:30:00" -> "1:30 PM". */
export function formatClock(value: string) {
  const [hours = 0, minutes = 0] = value.split(':').map(Number)
  if (hours === 24) return 'Midnight'
  const suffix = hours >= 12 ? 'PM' : 'AM'
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

export function formatBookingWhen(startIso: string, endIso: string, timeZone: string) {
  return `${formatShortDate(startIso, timeZone)} · ${formatTimeRange(startIso, endIso, timeZone)} ${timeZoneAbbreviation(timeZone, Date.parse(startIso))}`
}
