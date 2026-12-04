import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { AccountShell } from '@/components/account/account-shell'
import { getAccount } from '@/lib/account/session'

export const metadata: Metadata = {
  title: 'Admin | DRVN Results',
  robots: { index: false },
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { profile } = await getAccount()
  if (profile.role !== 'admin') notFound()
  return <AccountShell>{children}</AccountShell>
}
