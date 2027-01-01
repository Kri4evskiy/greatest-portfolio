import { Button } from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'

interface HeroActionRowProps {
  ctaPrimary: string
  ctaSecondary: string
}

export function HeroActionRow({ ctaPrimary, ctaSecondary }: HeroActionRowProps) {
  return (
    <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
      <Button asChild variant="accent" size="lg" className="group w-full justify-center gap-2 sm:w-auto">
        <Link href={APP_ROUTES.architecture}>
          <span>{ctaPrimary}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      </Button>

      <Button asChild variant="outline" size="lg" className="group w-full justify-center gap-2 sm:w-auto">
        <Link href={APP_ROUTES.cv}>
          <span>{ctaSecondary}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
        </Link>
      </Button>
    </div>
  )
}
