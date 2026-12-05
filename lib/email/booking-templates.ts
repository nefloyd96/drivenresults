const INK = '#111111'
const MUTED = '#5c5c5c'
const LINE = '#e6e6e6'
const ACCENT = '#f5c400'
const PAPER = '#f4f4f4'

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

type Row = { label: string; value: string; href?: string }

function rowsHtml(rows: Row[]) {
  return rows
    .map(({ label, value, href }) => {
      const content = href
        ? `<a href="${escapeHtml(href)}" style="color:${INK};text-decoration:underline;">${escapeHtml(value)}</a>`
        : escapeHtml(value).replace(/\n/g, '<br>')
      return `<tr>
        <td style="padding:10px 0;border-top:1px solid ${LINE};color:${MUTED};font-size:13px;width:110px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:10px 0;border-top:1px solid ${LINE};color:${INK};font-size:14px;line-height:1.5;vertical-align:top;">${content}</td>
      </tr>`
    })
    .join('')
}

function layout({
  preheader,
  eyebrow,
  heading,
  intro,
  rows,
  cta,
  footer,
}: {
  preheader: string
  eyebrow: string
  heading: string
  intro: string
  rows: Row[]
  cta?: { label: string; href: string }
  footer: string
}) {
  const button = cta
    ? `<tr><td style="padding-top:24px;">
        <a href="${escapeHtml(cta.href)}" style="display:inline-block;background:${ACCENT};color:${INK};font-weight:700;font-size:14px;text-decoration:none;padding:12px 20px;border-radius:8px;">${escapeHtml(cta.label)}</a>
      </td></tr>`
    : ''

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:${PAPER};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:${INK};padding:18px 28px;color:#ffffff;font-weight:800;font-size:16px;letter-spacing:0.5px;">DRVN <span style="color:${ACCENT};">RESULTS</span></td></tr>
        <tr><td style="padding:28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="color:${MUTED};font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">${escapeHtml(eyebrow)}</td></tr>
            <tr><td style="padding-top:8px;color:${INK};font-size:22px;font-weight:800;line-height:1.3;">${escapeHtml(heading)}</td></tr>
            <tr><td style="padding:12px 0 20px;color:${MUTED};font-size:15px;line-height:1.6;">${escapeHtml(intro)}</td></tr>
            <tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsHtml(rows)}</table></td></tr>
            ${button}
          </table>
        </td></tr>
        <tr><td style="padding:16px 28px;border-top:1px solid ${LINE};color:${MUTED};font-size:12px;line-height:1.5;">${escapeHtml(footer)}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

function rowsText(rows: Row[]) {
  return rows.map(({ label, value }) => `${label}: ${value}`).join('\n')
}

export type NewBookingEmailData = {
  reference: string
  sessionName: string
  clientName: string
  clientEmail: string
  company: string | null
  note: string | null
  whenBusiness: string
  whenClient: string | null
  adminUrl: string
  isGuest: boolean
  intake: { label: string; value: string }[]
}

export function newBookingAdminEmail(data: NewBookingEmailData) {
  const rows: Row[] = [
    { label: 'Client', value: data.isGuest ? `${data.clientName} (guest, no account)` : data.clientName },
    { label: 'Email', value: data.clientEmail, href: `mailto:${data.clientEmail}` },
    ...(data.company ? [{ label: 'Company', value: data.company }] : []),
    { label: 'Session', value: data.sessionName },
    { label: 'When', value: data.whenBusiness },
    ...(data.whenClient ? [{ label: 'Their time', value: data.whenClient }] : []),
    { label: 'Reference', value: data.reference },
    ...(data.note ? [{ label: 'Note', value: data.note }] : []),
    ...data.intake,
  ]
  const intro = `${data.clientName} asked for a ${data.sessionName}. It stays pending until you confirm or decline it.`

  return {
    subject: `New booking request: ${data.clientName}, ${data.whenBusiness}`,
    html: layout({
      preheader: `${data.sessionName} on ${data.whenBusiness}`,
      eyebrow: 'New booking request',
      heading: `${data.sessionName} with ${data.clientName}`,
      intro,
      rows,
      cta: { label: 'Review request', href: data.adminUrl },
      footer: 'Reply to this email to write to the client directly. You get this alert because you are a DRVN Results admin.',
    }),
    text: `New booking request\n\n${intro}\n\n${rowsText(rows)}\n\nReview it: ${data.adminUrl}\n`,
  }
}

export type GuestVerifyEmailData = {
  reference: string
  sessionName: string
  firstName: string
  when: string
  confirmUrl: string
  /** e.g. "1 hour" or "30 minutes" */
  validFor: string
}

export function guestVerifyEmail(data: GuestVerifyEmailData) {
  const rows: Row[] = [
    { label: 'Session', value: data.sessionName },
    { label: 'Requested', value: data.when },
    { label: 'Reference', value: data.reference },
  ]
  const intro = `Hi ${data.firstName}, please confirm this is your email so we can send your request to our team. The time isn't held until you do, and the link works for ${data.validFor}.`
  const ignore = "Didn't ask for this? Ignore this email and nothing will be booked."

  return {
    subject: `Confirm your strategy call request (${data.reference})`,
    html: layout({
      preheader: `Confirm your request for ${data.when}`,
      eyebrow: 'One more step',
      heading: 'Confirm your request',
      intro,
      rows,
      cta: { label: 'Confirm my request', href: data.confirmUrl },
      footer: `${ignore} If the button doesn't work, paste this link into your browser: ${data.confirmUrl}`,
    }),
    text: `Confirm your request\n\n${intro}\n\n${rowsText(rows)}\n\nConfirm it here: ${data.confirmUrl}\n\n${ignore}\n`,
  }
}

export type BookingReceivedEmailData = {
  reference: string
  sessionName: string
  firstName: string
  when: string
  /** Null for guests, who have no dashboard; they manage the request by replying to the email. */
  dashboardUrl: string | null
}

export function bookingReceivedClientEmail(data: BookingReceivedEmailData) {
  const rows: Row[] = [
    { label: 'Session', value: data.sessionName },
    { label: 'Requested', value: data.when },
    { label: 'Reference', value: data.reference },
    { label: 'Status', value: 'Awaiting review' },
  ]
  const intro = data.dashboardUrl
    ? `Thanks, ${data.firstName}. We have your request and will review it shortly. This time is held for you while we do, and you can check its status or withdraw it from your dashboard.`
    : `Thanks, ${data.firstName}. We have your request and will review it shortly. This time is held for you while we do. To change or cancel it, just reply to this email.`

  return {
    subject: `We got your request (${data.reference})`,
    html: layout({
      preheader: `${data.sessionName} on ${data.when} is awaiting review`,
      eyebrow: 'Request received',
      heading: 'Your strategy call request is in',
      intro,
      rows,
      cta: data.dashboardUrl ? { label: 'View your bookings', href: data.dashboardUrl } : undefined,
      footer: 'Questions? Just reply to this email.',
    }),
    text: `Request received\n\n${intro}\n\n${rowsText(rows)}\n${data.dashboardUrl ? `\nYour bookings: ${data.dashboardUrl}\n` : ''}`,
  }
}
