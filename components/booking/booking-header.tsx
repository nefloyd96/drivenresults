import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

const logoUrl =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/DRVN%20Logo-B72iPSLQHFCOwWgUrPkCGLPH5KVgiC.png'

export function BookingHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="border-b border-border/70">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 lg:px-8">
        <Link href="/" aria-label="DRVN Results home">
          <Image src={logoUrl} alt="DRVN Results" width={128} height={64} className="h-14 w-auto object-contain" priority />
        </Link>
        <nav aria-label="Booking" className="flex items-center gap-5 text-sm text-muted-foreground">
          <Link href="/" className="hidden items-center gap-2 transition hover:text-primary sm:inline-flex">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to site
          </Link>
          <Link
            href={signedIn ? '/dashboard' : '/login?next=%2Fbook'}
            className="inline-flex min-h-10 items-center rounded-full border border-border px-4 font-semibold text-foreground transition hover:border-primary/60 hover:text-primary"
          >
            {signedIn ? 'Dashboard' : 'Log in'}
          </Link>
        </nav>
      </div>
    </header>
  )
}
