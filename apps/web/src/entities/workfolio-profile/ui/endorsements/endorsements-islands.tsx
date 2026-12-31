'use client'

import { Button } from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'

interface RecommendationQuoteBodyProps {
  quote: string
  readMoreLabel: string
  readLessLabel: string
}

const LONG_RECOMMENDATION_THRESHOLD = 360

/**
 * Renders full verbatim quote text in SSR HTML for Googlebot and `Ctrl+F` while
 * clamping long quotes visually on the client until expanded.
 */
export function RecommendationQuoteBody({ quote, readMoreLabel, readLessLabel }: RecommendationQuoteBodyProps) {
  const [expanded, setExpanded] = useState(false)
  const paragraphs = quote.split('\n\n')
  const isLong = quote.length > LONG_RECOMMENDATION_THRESHOLD

  return (
    <div className="space-y-2.5">
      <blockquote
        className={`space-y-2.5 text-xs leading-relaxed text-foreground/85 print:line-clamp-none sm:text-[13px] ${
          isLong && !expanded ? 'line-clamp-4' : ''
        }`}
      >
        {paragraphs.map((paragraph) => (
          <p key={paragraph} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </blockquote>

      {isLong ? (
        <Button
          type="button"
          variant="ghost"
          size="inline"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="font-mono text-[11px] font-normal text-muted-foreground hover:bg-transparent hover:text-brand-accent print:hidden"
        >
          <span>{expanded ? readLessLabel : readMoreLabel}</span>
        </Button>
      ) : null}
    </div>
  )
}

interface TrackedRecommendationLinkProps {
  href: string
  label: string
  source: 'home_endorsements' | 'cv_endorsements'
  className?: string | undefined
}

export function TrackedRecommendationLink({ href, label, source, className }: TrackedRecommendationLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() =>
        trackEvent(CLIENT_ANALYTICS_EVENTS.recommendationLinkClicked, {
          source,
          target: 'linkedin_recommendations',
        })
      }
      className={
        className ??
        'group inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent'
      }
    >
      <span>{label}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
    </a>
  )
}
