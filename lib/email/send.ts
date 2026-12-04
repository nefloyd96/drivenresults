import 'server-only'
import { Resend } from 'resend'
import { createAdminClient } from '@/lib/supabase/admin'

export type EmailSender = {
  name: string
  from: string
  replyTo: string
}

export type OutgoingEmail = {
  template: string
  to: string[]
  subject: string
  html: string
  text: string
  replyTo?: string
  bookingId?: string
}

let resend: Resend | null = null

function getResend() {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return null
  resend ??= new Resend(apiKey)
  return resend
}

function displayName(name: string) {
  return name.replace(/["<>\r\n]/g, '').trim() || 'DRVN Results'
}

/**
 * Sends one email through Resend and records the outcome in notification_log.
 * Never throws: a failed email must not undo the booking that triggered it.
 */
export async function sendEmail(sender: EmailSender, email: OutgoingEmail) {
  const to = [...new Set(email.to.map((address) => address.trim().toLowerCase()).filter(Boolean))]
  if (to.length === 0) return

  let messageId: string | null = null
  let failure: string | null = null

  const client = getResend()
  if (!client) {
    failure = 'RESEND_API_KEY is not set'
  } else {
    try {
      const { data, error } = await client.emails.send({
        from: `${displayName(sender.name)} <${sender.from}>`,
        to,
        replyTo: email.replyTo ?? sender.replyTo,
        subject: email.subject,
        html: email.html,
        text: email.text,
      })
      if (error) failure = error.message
      else messageId = data?.id ?? null
    } catch (error) {
      failure = error instanceof Error ? error.message : 'Unknown email error'
    }
  }

  if (failure) console.error(`[email] ${email.template} to ${to.length} recipient(s) failed: ${failure}`)

  const { error: logError } = await createAdminClient()
    .from('notification_log')
    .insert(
      to.map((recipient) => ({
        template: email.template,
        recipient,
        booking_id: email.bookingId ?? null,
        provider_message_id: messageId,
        status: failure ? 'failed' : 'sent',
        error: failure?.slice(0, 2000) ?? null,
      })),
    )
  if (logError) console.error(`[email] could not record ${email.template}: ${logError.message}`)
}
