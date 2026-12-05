export type ActionState = {
  status: 'idle' | 'error' | 'success'
  message?: string
  reference?: string
  email?: string
  fieldErrors?: Record<string, string[] | undefined>
}

export const initialActionState: ActionState = { status: 'idle' }

export type BookingStatus =
  | 'unverified'
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'completed'
  | 'no_show'

export const STATUS_LABELS: Record<BookingStatus, string> = {
  unverified: 'Unverified',
  pending: 'Awaiting review',
  confirmed: 'Confirmed',
  rejected: 'Declined',
  cancelled: 'Cancelled',
  completed: 'Completed',
  no_show: 'No-show',
}

export const LOCATION_LABELS = {
  google_meet: 'Google Meet video call',
  phone: 'Phone call',
  in_person: 'In person',
} as const
