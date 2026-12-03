import 'server-only'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type AccountProfile = {
  id: string
  email: string
  full_name: string | null
  company: string | null
  phone: string | null
  website: string | null
  timezone: string
  role: 'user' | 'client' | 'admin'
  status: 'active' | 'rejected' | 'banned'
}

const PROFILE_COLUMNS = 'id, email, full_name, company, phone, website, timezone, role, status'

/** One lookup per request, shared by the account layout and its pages. */
export const getAccount = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).maybeSingle()
  const profile = data as AccountProfile | null

  if (!profile || profile.status === 'banned') redirect('/login?error=account_disabled')

  return { supabase, user, profile }
})

export function displayName(profile: Pick<AccountProfile, 'full_name' | 'email'>) {
  return profile.full_name?.trim() || profile.email
}

export function initials(profile: Pick<AccountProfile, 'full_name' | 'email'>) {
  const name = profile.full_name?.trim()
  if (name) {
    const parts = name.split(/\s+/)
    return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase()
  }
  return (profile.email[0] ?? '?').toUpperCase()
}

export const ROLE_LABELS: Record<AccountProfile['role'], string> = {
  user: 'Member',
  client: 'Client',
  admin: 'Admin',
}
