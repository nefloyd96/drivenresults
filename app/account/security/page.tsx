import type { Metadata } from 'next'
import { LoginHistory, type LoginHistoryEvent } from '@/components/account/login-history'
import { ChangeEmailForm, ChangePasswordForm, SignOutOthersForm } from '@/components/account/security-forms'
import { AccountPageHeader, SettingsSection } from '@/components/account/settings-section'
import { FormMessage } from '@/components/auth/form-message'
import { getAccount } from '@/lib/account/session'

export const metadata: Metadata = {
  title: 'Security | DRVN Results',
  robots: { index: false },
}

const EMAIL_CHANGE_NOTICES = {
  done: { tone: 'success', text: 'Your email address is updated. Use it the next time you log in.' },
  confirm_other: {
    tone: 'info',
    text: 'One link confirmed. Open the link sent to your other address to finish changing your email.',
  },
} as const

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ email_change?: string }>
}) {
  const { email_change: emailChange } = await searchParams
  const { supabase, user, profile } = await getAccount()

  const { data: events, error } = await supabase
    .from('login_events')
    .select('id, event_type, created_at, user_agent, city, country')
    .eq('profile_id', user.id)
    .order('created_at', { ascending: false })
    .limit(12)

  if (error) console.error('[account] Could not load login history:', error.code)

  const notice =
    emailChange && emailChange in EMAIL_CHANGE_NOTICES
      ? EMAIL_CHANGE_NOTICES[emailChange as keyof typeof EMAIL_CHANGE_NOTICES]
      : null

  return (
    <>
      <AccountPageHeader
        eyebrow="Account"
        title="Security"
        description="Manage how you log in, and check recent activity on your account."
      />

      {notice ? <FormMessage tone={notice.tone}>{notice.text}</FormMessage> : null}

      <div className="flex flex-col gap-10">
        <SettingsSection
          id="security-password"
          title="Password"
          description="Changing your password logs out every other device signed in to your account."
        >
          <ChangePasswordForm />
        </SettingsSection>

        <SettingsSection
          id="security-email"
          title="Email address"
          description={
            <div className="flex flex-col gap-2">
              <p>
                {'You log in with '}
                <span className="font-semibold break-all text-foreground">{profile.email}</span>.
              </p>
              {user.new_email ? (
                <p>
                  {'Waiting for confirmation of '}
                  <span className="font-semibold break-all text-foreground">{user.new_email}</span>.
                </p>
              ) : null}
            </div>
          }
        >
          <ChangeEmailForm />
        </SettingsSection>

        <SettingsSection
          id="security-devices"
          title="Other devices"
          description="End every session except the one you're using now."
        >
          <SignOutOthersForm />
        </SettingsSection>

        <SettingsSection
          id="security-activity"
          title="Recent activity"
          description={`The last sign-ins and account changes, in your time zone (${profile.timezone.replaceAll('_', ' ')}). Don't recognise something? Change your password.`}
        >
          {error ? (
            <p className="text-sm leading-6 text-muted-foreground">
              {"We couldn't load your activity right now. Please refresh to try again."}
            </p>
          ) : (
            <LoginHistory events={(events ?? []) as LoginHistoryEvent[]} timeZone={profile.timezone} />
          )}
        </SettingsSection>
      </div>
    </>
  )
}
