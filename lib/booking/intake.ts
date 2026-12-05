/** Answers from the home page audit form, carried to /book in sessionStorage and saved on the booking. */
export const INTAKE_STORAGE_KEY = 'drvn:audit-intake'

export const INTAKE_FIELDS = [
  ['website', 'Website'],
  ['industry', 'Industry'],
  ['budget', 'Monthly ad budget'],
  ['stage', 'Business stage'],
  ['offer', 'Offer and audience'],
  ['goal', 'Growth goal'],
  ['challenges', 'Tried so far'],
  ['timing', 'Looking to start'],
] as const

export type IntakeKey = (typeof INTAKE_FIELDS)[number][0]
export type Intake = Partial<Record<IntakeKey, string>>
export type StoredIntake = Intake & { name?: string; company?: string; email?: string }

const MAX_ANSWER_LENGTH = 2000

export function cleanIntake(value: unknown): Intake | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const source = value as Record<string, unknown>
  const intake: Intake = {}
  for (const [key] of INTAKE_FIELDS) {
    const answer = source[key]
    if (typeof answer === 'string' && answer.trim()) intake[key] = answer.trim().slice(0, MAX_ANSWER_LENGTH)
  }
  return Object.keys(intake).length > 0 ? intake : null
}

export function parseIntakeJson(raw: string | null | undefined): Intake | null {
  if (!raw) return null
  try {
    return cleanIntake(JSON.parse(raw))
  } catch {
    return null
  }
}

export function intakeRows(intake: unknown) {
  const clean = cleanIntake(intake)
  if (!clean) return []
  return INTAKE_FIELDS.flatMap(([key, label]) => (clean[key] ? [{ label, value: clean[key] }] : []))
}
