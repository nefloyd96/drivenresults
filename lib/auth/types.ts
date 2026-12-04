export type AuthFormState = {
  status: 'idle' | 'error' | 'success'
  code?: 'email_not_confirmed'
  message?: string
  fieldErrors?: Record<string, string[] | undefined>
  values?: Record<string, string>
}

export const initialAuthFormState: AuthFormState = { status: 'idle' }
