import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { SubmitButton } from '@/components/auth/submit-button'
import { signOut } from '@/lib/auth/actions'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Dashboard | DRVN Results',
  robots: { index: false },
}

export default async function DashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/dashboard')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle()

  const firstName = profile?.full_name?.split(' ')[0]

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-center gap-8 px-5 py-16">
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Signed in</p>
        <h1 className="text-3xl font-black tracking-[-0.04em] text-balance text-foreground sm:text-4xl">
          {firstName ? `Welcome, ${firstName}.` : 'Welcome.'}
        </h1>
        <p className="text-sm leading-6 text-muted-foreground">
          {`You're signed in as ${user.email}. Booking and tracking sessions will appear here soon.`}
        </p>
      </div>
      <form action={signOut}>
        <SubmitButton variant="outline" pendingLabel="Logging out…" className="sm:w-fit">
          Log out
        </SubmitButton>
      </form>
    </main>
  )
}
