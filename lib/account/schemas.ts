import { z } from 'zod'
import { isValidTimeZone } from '@/lib/account/timezones'
import { emailField, newPasswordField } from '@/lib/auth/schemas'

const PHONE_PATTERN = /^\+?[0-9 ().-]+$/

const website = z
  .string()
  .trim()
  .max(300, 'Use 300 characters or fewer.')
  .transform((value) => (value && !/^https?:\/\//i.test(value) ? `https://${value}` : value))
  .refine((value) => {
    if (!value) return true
    if (value.length > 300) return false
    try {
      const url = new URL(value)
      return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')
    } catch {
      return false
    }
  }, 'Enter a valid website, like example.com.')

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your name.').max(120, 'Use 120 characters or fewer.'),
  company: z.string().trim().max(160, 'Use 160 characters or fewer.'),
  phone: z
    .string()
    .trim()
    .max(40, 'Use 40 characters or fewer.')
    .refine(
      (value) => !value || (PHONE_PATTERN.test(value) && (value.match(/\d/g)?.length ?? 0) >= 7),
      'Enter a valid phone number, including the area code.',
    ),
  website,
  timezone: z
    .string()
    .trim()
    .max(64)
    .refine((value) => isValidTimeZone(value), 'Choose a time zone from the list.'),
})

const currentPassword = z
  .string()
  .min(1, 'Enter your current password.')
  .max(72, 'Use 72 characters or fewer.')

export const changePasswordSchema = z
  .object({ currentPassword, password: newPasswordField })
  .refine((data) => data.currentPassword !== data.password, {
    path: ['password'],
    message: 'Choose a password that is different from your current one.',
  })

export const changeEmailSchema = z.object({ newEmail: emailField, currentPassword })
