import { z } from 'zod'

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(320, 'Enter a valid email address.')
  .pipe(z.email('Enter a valid email address.'))

const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Use 72 characters or fewer.')

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your name.').max(120, 'Use 120 characters or fewer.'),
  email,
  company: z.string().trim().max(160, 'Use 160 characters or fewer.'),
  password: newPassword,
  timezone: z.string().trim().max(64),
})

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.').max(72, 'Use 72 characters or fewer.'),
})

export const emailOnlySchema = z.object({ email })

export const newPasswordSchema = z.object({ password: newPassword })

export { email as emailField, newPassword as newPasswordField }
