import type { ReactNode } from 'react'

export function AccountPageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string
  title: string
  description: string
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="text-3xl font-black leading-tight tracking-[-0.04em] text-balance text-foreground sm:text-4xl">
        {title}
      </h1>
      <p className="max-w-2xl text-sm leading-6 text-pretty text-muted-foreground">{description}</p>
    </div>
  )
}

export function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-5 border-t border-border pt-8 lg:flex-row lg:gap-12"
    >
      <div className="flex flex-col gap-2 lg:w-72 lg:shrink-0">
        <h2 id={id} className="text-lg font-bold tracking-tight text-foreground">
          {title}
        </h2>
        <div className="text-sm leading-6 text-pretty text-muted-foreground">{description}</div>
      </div>
      <div className="min-w-0 flex-1 rounded-2xl border border-border bg-card p-5 sm:p-7">{children}</div>
    </section>
  )
}
