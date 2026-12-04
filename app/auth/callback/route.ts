import { NextResponse, type NextRequest } from 'next/server'
import { recordLoginEvent } from '@/lib/auth/login-events'
import {
  amrFromIssuedAccessToken,
  isRecentEmailChange,
  isRecentRecovery,
} from '@/lib/auth/recovery'
import { RESET_PASSWORD_PATH, safeNextPath } from '@/lib/auth/redirects'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const next = safeNextPath(searchParams.get('next'))
  const errorCode = searchParams.get('error_code')

  if (errorCode) {
    const reason = errorCode === 'otp_expired' ? 'expired' : 'invalid'
    return NextResponse.redirect(`${origin}/auth/error?reason=${reason}`)
  }

  const code = searchParams.get('code')

  // With secure email change on, the first of the two links only returns a
  // message; the change finishes when the other address confirms.
  if (!code && searchParams.get('message')) {
    return NextResponse.redirect(`${origin}/account/security?email_change=confirm_other`)
  }

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data.user) {
      // The preview redirect proxy can drop query strings, so reset and
      // email-change links are recognised by how the session was created.
      const amr = amrFromIssuedAccessToken(data.session.access_token)
      if (isRecentRecovery(amr)) {
        return NextResponse.redirect(`${origin}${RESET_PASSWORD_PATH}`)
      }

      if (isRecentEmailChange(amr)) {
        await recordLoginEvent({
          eventType: 'email_changed',
          profileId: data.user.id,
          email: data.user.email,
        })
        return NextResponse.redirect(`${origin}/account/security?email_change=done`)
      }

      await recordLoginEvent({ eventType: 'sign_in', profileId: data.user.id, email: data.user.email })
      return NextResponse.redirect(`${origin}${next}`)
    }

    if (error) console.error('[auth] Code exchange failed:', error.code ?? error.status)
  }

  return NextResponse.redirect(`${origin}/auth/error?reason=invalid`)
}
