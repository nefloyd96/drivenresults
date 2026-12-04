import type { Metadata } from 'next'
import Link from 'next/link'
import { Avatar } from '@/components/account/avatar'
import { ProfileForm } from '@/components/account/profile-form'
import { AccountPageHeader, SettingsSection } from '@/components/account/settings-section'
import { ROLE_LABELS, displayName, getAccount } from '@/lib/account/session'
import { listTimeZones } from '@/lib/account/timezones'

export const metadata: Metadata = {
  title: 'Profile | DRVN Results',
  robots: { index: false },
}

export default async function ProfilePage() {
  const { profile } = await getAccount()

  return (
    <>
      <AccountPageHeader
        eyebrow="Account"
        title="Profile"
        description="How the DRVN Results team knows you, and the time zone we use to show your sessions."
      />

      <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <Avatar profile={profile} size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate text-lg font-bold tracking-tight text-foreground">{displayName(profile)}</p>
          <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
        </div>
        <span className="ml-auto shrink-0 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-primary">
          {ROLE_LABELS[profile.role]}
        </span>
      </div>

      <div className="flex flex-col gap-10">
        <SettingsSection
          id="profile-details"
          title="Your details"
          description="Shown to our team on your session requests. Only you and DRVN Results can see them."
        >
          <ProfileForm
            profile={{
              fullName: profile.full_name ?? '',
              company: profile.company ?? '',
              phone: profile.phone ?? '',
              website: profile.website ?? '',
              timezone: profile.timezone,
            }}
            timeZones={listTimeZones()}
          />
        </SettingsSection>

        <SettingsSection
          id="profile-email"
          title="Email"
          description="Used to log in and for every session email."
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="truncate text-sm font-semibold text-foreground">{profile.email}</p>
            <Link
              href="/account/security#security-email"
              className="w-fit rounded text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Change in Security
            </Link>
          </div>
        </SettingsSection>
      </div>
    </>
  )
}
