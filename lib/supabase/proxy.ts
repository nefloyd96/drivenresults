import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const SIGNED_IN_PREFIXES = ['/dashboard', '/account', '/admin']
const ADMIN_PREFIX = '/admin'

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function redirectWithCookies(
  request: NextRequest,
  sessionResponse: NextResponse,
  pathname: string,
  params: Record<string, string> = {},
) {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  url.search = ''
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }
  const redirect = NextResponse.redirect(url)
  // Carry over refreshed or cleared auth cookies so the browser and server
  // agree on the session after the redirect.
  sessionResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
  return redirect
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  // Create a new client on every request; never share one across requests.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Secure cookies in production; not in dev, so localhost still works.
      cookieOptions: { secure: process.env.NODE_ENV === 'production' },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  // getUser() must run immediately after creating the client: it refreshes an
  // expired session, and skipping it can sign users out at random.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl
  const needsSignIn = SIGNED_IN_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix))

  if (!needsSignIn) {
    return supabaseResponse
  }

  if (!user) {
    return redirectWithCookies(request, supabaseResponse, '/login', {
      next: `${pathname}${request.nextUrl.search}`,
    })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, status')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile || profile.status === 'banned') {
    await supabase.auth.signOut()
    return redirectWithCookies(request, supabaseResponse, '/login', {
      error: 'account_disabled',
    })
  }

  // This redirect is for convenience only; row level security is what actually
  // keeps non-admins out of admin data.
  if (matchesPrefix(pathname, ADMIN_PREFIX) && profile.role !== 'admin') {
    return redirectWithCookies(request, supabaseResponse, '/dashboard')
  }

  return supabaseResponse
}
