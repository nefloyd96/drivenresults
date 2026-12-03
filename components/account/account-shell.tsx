import { LogOut } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { AccountNav } from '@/components/account/account-nav'
import { Avatar } from '@/components/account/avatar'
import { getAccount, displayName } from '@/lib/account/session'
import { signOut } from '@/lib/auth/actions'
import { LOGO_URL } from '@/lib/brand'

export async function AccountShell({ children }: { children: ReactNode }) {
  const { profile } = await getAccount()
  const name = displayName(profile)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-6 px-5 sm:px-8">
          <Link href="/dashboard" className="shrink-0 rounded-lg">
            <Image
              src={LOGO_URL}
              alt="DRVN Results account home"
              width={96}
              height={48}
              className="h-10 w-auto object-contain"
              priority
            />
          </Link>

          <AccountNav className="hidden md:block" isAdmin={profile.role === 'admin'} />

          <div className="ml-auto flex items-center gap-3">
            <div className="hidden min-w-0 flex-col items-end sm:flex md:hidden lg:flex">
              <span className="max-w-48 truncate text-sm font-semibold text-foreground">{name}</span>
              {profile.full_name ? (
                <span className="max-w-48 truncate text-xs text-muted-foreground">{profile.email}</span>
              ) : null}
            </div>
            <Avatar profile={profile} size="sm" />
            <form action={signOut}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-2 rounded-full border border-border px-3.5 text-sm font-medium text-muted-foreground transition-colors outline-none hover:border-primary/60 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only md:sr-only lg:not-sr-only">Log out</span>
              </button>
            </form>
          </div>
        </div>

        <AccountNav
          className="overflow-x-auto border-t border-border px-4 py-2 md:hidden"
          isAdmin={profile.role === 'admin'}
        />
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-5 py-10 sm:px-8 sm:py-14">
        {children}
      </main>
    </div>
  )
}
