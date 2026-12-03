import { NextResponse, type NextRequest } from 'next/server'
import { recordLoginEvent } from '@/lib/auth/login-events'
import { safeNextPath } from '@/lib/auth/redirects'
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
  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data.user) {
      await recordLoginEvent({ eventType: 'sign_in', profileId: data.user.id, email: data.user.email })
      return NextResponse.redirect(`${origin}${next}`)
    }

    if (error) console.error('[auth] Code exchange failed:', error.code ?? error.status)
  }

  return NextResponse.redirect(`${origin}/auth/error?reason=invalid`)
}
