import type { SupportedLocale } from '@repo/shared-schemas'
import { EditorialSectionHeader, HairlineList } from '@repo/ui'
import { getTranslations } from 'next-intl/server'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import { CaseStudyArchiveRow, CaseStudyReadButton } from './case-study-controls'

interface CaseStudyConfig {
  id:
    | 'ai-gateway-multi-llm'
    | 'zero-trust-jwt-sse'
    | 'redis-production-layer'
    | 'this-project-engine'
    | 'monorepo-buildkit-docker'
  tags: readonly string[]
  articleSlug: string
  articleCategory: string
  isFlagship?: boolean
}

const CASE_STUDY_CONFIGS: readonly CaseStudyConfig[] = [
  {
    id: 'ai-gateway-multi-llm',
    tags: ['Native Fetch', 'Multi-LLM Failover', 'Turnstile', '6-Key Redis Lua', 'MiniSearch BM25'],
    articleSlug: 'ai-gateway/provider-agnostic-ai-gateway-architecture-and-security',
    articleCategory: 'this-project',
    isFlagship: true,
  },
  {
    id: 'zero-trust-jwt-sse',
    tags: ['scrypt + OTP', 'HttpOnly JWT + Refresh', 'OAuth PKCE', 'Edge Web Crypto', 'Redis Revocation'],
    articleSlug: 'security/production-auth-scrypt-dual-token-otp',
    articleCategory: 'this-project',
  },
  {
    id: 'redis-production-layer',
    tags: ['Upstash Redis EU', 'ioredis TLS', 'Atomic Lua', 'Cache-Aside Jitter', 'Sorted Sets'],
    articleSlug: 'backend-architecture/redis-rate-limiting-cache-and-session-revocation',
    articleCategory: 'this-project',
  },
  {
    id: 'this-project-engine',
    tags: ['Zero-Eval HAST MDX', 'Dual-Theme Shiki v4', 'SSG Cmd+K', '3-Tier Multi-Slug', 'Route-Split RSC'],
    articleSlug: 'knowledge-engine/server-mdx-ast-dual-theme-shiki',
    articleCategory: 'this-project',
  },
  {
    id: 'monorepo-buildkit-docker',
    tags: ['pnpm 12', 'Turborepo', 'TypeScript 7', 'Zod v4', 'Docker BuildKit'],
    articleSlug: 'monorepo-docker/pnpm-turborepo-tsconfig-biome',
    articleCategory: 'this-project',
  },
]

export const CASE_STUDY_COUNT = CASE_STUDY_CONFIGS.length

export async function WorkfolioProjectsSection({ locale }: { locale: SupportedLocale }) {
  const t = await getTranslations({ locale, namespace: 'Projects' })

  const flagship = CASE_STUDY_CONFIGS.find((item) => item.isFlagship) ?? CASE_STUDY_CONFIGS[0]
  const archiveItems = CASE_STUDY_CONFIGS.filter((item) => item.id !== flagship?.id)

  return (
    <section id="projects" className="scroll-mt-20 space-y-8">
      <EditorialSectionHeader indexLabel={t('indexLabel')} title={t('title')} description={t('subtitle')} />

      {/* 1 Flagship Wide Architecture Showcase */}
      {flagship ? (
        <ScrollReveal>
          <div className="rounded-2xl border border-border/80 bg-surface-subtle/55 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <span className="font-medium uppercase tracking-[0.12em] text-brand-accent">{t('flagshipBadge')}</span>
              <span className="text-muted-foreground">{t(`items.${flagship.id}.metrics`)}</span>
            </div>

            <h3 className="mt-3 max-w-3xl text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {t(`items.${flagship.id}.title`)}
            </h3>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              {t(`items.${flagship.id}.subtitle`)}
            </p>

            <div className="mt-5 flex flex-col justify-between gap-4 border-t border-border/60 pt-4 sm:flex-row sm:items-center">
              <p className="font-mono text-[11px] text-muted-foreground">{flagship.tags.join(' · ')}</p>
              <CaseStudyReadButton
                category={flagship.articleCategory}
                slug={flagship.articleSlug}
                readUnlockedLabel={t('readUnlocked')}
                readLockedLabel={t('readLocked')}
              />
            </div>
          </div>
        </ScrollReveal>
      ) : null}

      {/* Editorial Work Archive (Hairline List) */}
      <HairlineList>
        {archiveItems.map((item) => (
          <div key={item.id}>
            <ScrollReveal>
              <CaseStudyArchiveRow
                category={item.articleCategory}
                slug={item.articleSlug}
                title={t(`items.${item.id}.title`)}
                subtitle={t(`items.${item.id}.subtitle`)}
                metrics={t(`items.${item.id}.metrics`)}
                tags={item.tags}
              />
            </ScrollReveal>
          </div>
        ))}
      </HairlineList>
    </section>
  )
}
