'use client'

import { Badge } from '@repo/ui'
import { FlaskConical } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'

const XyflowArchitectureLab = dynamic(
  () => import('./xyflow-architecture/ui/xyflow-architecture-lab').then((mod) => mod.XyflowArchitectureLab),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[28rem] items-center justify-center rounded-xl border border-border/80 bg-surface-subtle/50 font-mono text-xs text-muted-foreground">
        Loading @xyflow/react canvas...
      </div>
    ),
  },
)

const RedisPlaygroundLab = dynamic(
  () => import('./redis-playground/ui/redis-playground-lab').then((mod) => mod.RedisPlaygroundLab),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[26rem] items-center justify-center rounded-xl border border-border/80 bg-surface-subtle/50 font-mono text-xs text-muted-foreground">
        Loading Redis Playground...
      </div>
    ),
  },
)

const HighLoadStorefrontLab = dynamic(
  () => import('./high-load-storefront/ui/high-load-storefront-lab').then((mod) => mod.HighLoadStorefrontLab),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[28rem] items-center justify-center rounded-xl border border-border/80 bg-surface-subtle/50 font-mono text-xs text-muted-foreground">
        Initializing Web Worker &amp; @tanstack/react-virtual...
      </div>
    ),
  },
)

const RwaOnchainExplorerLab = dynamic(
  () => import('./rwa-onchain-explorer/ui/rwa-onchain-explorer-lab').then((mod) => mod.RwaOnchainExplorerLab),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[28rem] items-center justify-center rounded-xl border border-border/80 bg-surface-subtle/50 font-mono text-xs text-muted-foreground">
        Loading D3.js RWA Analytics...
      </div>
    ),
  },
)

const ReactCompilerLab = dynamic(
  () => import('./react-compiler/ui/react-compiler-lab').then((mod) => mod.ReactCompilerLab),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[26rem] items-center justify-center rounded-xl border border-border/80 bg-surface-subtle/50 font-mono text-xs text-muted-foreground">
        Loading React 19 Compiler Render Tree...
      </div>
    ),
  },
)

interface LabWorkspaceLoaderProps {
  readonly slug: string
  readonly techStack: readonly string[]
}

export function LabWorkspaceLoader({ slug, techStack }: LabWorkspaceLoaderProps) {
  const t = useTranslations('EngineeringLab')

  if (slug === 'xyflow-architecture') {
    return <XyflowArchitectureLab />
  }
  if (slug === 'redis-playground') {
    return <RedisPlaygroundLab />
  }
  if (slug === 'high-load-storefront') {
    return <HighLoadStorefrontLab />
  }
  if (slug === 'rwa-onchain-explorer') {
    return <RwaOnchainExplorerLab />
  }
  if (slug === 'react-compiler') {
    return <ReactCompilerLab />
  }

  return (
    <div
      data-testid={`lab-canvas-${slug}`}
      className="flex min-h-[26rem] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-subtle/50 p-8 text-center"
    >
      <div className="max-w-md space-y-3">
        <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-border/80 bg-card text-brand-accent">
          <FlaskConical aria-hidden="true" className="h-5 w-5" />
        </span>
        <h2 className="text-base font-semibold text-foreground">{t('shellPlaceholderTitle')}</h2>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">{t('shellPlaceholderBody')}</p>
        <div className="flex flex-wrap justify-center gap-1.5 pt-2">
          {techStack.map((tech) => (
            <Badge
              key={tech}
              variant="outline"
              size="sm"
              className="border-border/70 bg-card px-2 font-mono font-normal"
            >
              {tech}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  )
}
