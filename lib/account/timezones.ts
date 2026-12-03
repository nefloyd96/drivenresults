export function listTimeZones(): string[] {
  const zones = Intl.supportedValuesOf('timeZone')
  return zones.includes('UTC') ? zones : [...zones, 'UTC']
}

export function isValidTimeZone(value: string) {
  if (!value || value.length > 64) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function formatTimeZoneLabel(zone: string) {
  return zone.replaceAll('_', ' ').replaceAll('/', ' / ')
}
