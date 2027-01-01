'use client'

import { Button } from '@repo/ui'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type KeyboardEvent, useCallback, useEffect, useState } from 'react'
import {
  RecommendationAvatar,
  type RecommendationCarouselItem,
  RecommendationQuoteDialog,
} from './recommendation-quote-dialog'

export type { RecommendationCarouselItem } from './recommendation-quote-dialog'

export interface EndorsementsCarouselLabels {
  carouselAria: string
  prevSlide: string
  nextSlide: string
  goToSlideLabels: readonly string[]
  dragHint: string
  originalBadge: string
  readMore: string
  verifyAllOnLinkedIn: string
  closeDialog: string
}

interface EndorsementsCarouselProps {
  items: readonly RecommendationCarouselItem[]
  showOriginalBadge: boolean
  linkedinAllUrl: string
  labels: EndorsementsCarouselLabels
}

const CAROUSEL_LONG_QUOTE_THRESHOLD = 160

/**
 * Seamless infinite looping recommendations carousel powered by `embla-carousel-react`
 * (`loop: true` translates real DOM slides without cloning, keeping SSR HTML, SEO, and
 * `Ctrl+F` clean with zero CLS). Full multi-paragraph quotes open in a `@repo/ui Dialog`
 * so all visible cards stay equal height.
 */
export function EndorsementsCarousel({ items, showOriginalBadge, linkedinAllUrl, labels }: EndorsementsCarouselProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [activeRec, setActiveRec] = useState<RecommendationCarouselItem | null>(null)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncPreference = () => setPrefersReducedMotion(media.matches)
    syncPreference()
    media.addEventListener('change', syncPreference)
    return () => media.removeEventListener('change', syncPreference)
  }, [])

  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop: true,
    align: 'start',
    slidesToScroll: 1,
    duration: prefersReducedMotion ? 0 : 24,
  })

  useEffect(() => {
    if (!emblaApi) return
    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap())
    onSelect()
    emblaApi.on('select', onSelect)
    emblaApi.on('reInit', onSelect)
    return () => {
      emblaApi.off('select', onSelect)
      emblaApi.off('reInit', onSelect)
    }
  }, [emblaApi])

  const handlePrev = useCallback(() => {
    emblaApi?.scrollPrev()
  }, [emblaApi])

  const handleNext = useCallback(() => {
    emblaApi?.scrollNext()
  }, [emblaApi])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (activeRec !== null) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      handlePrev()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      handleNext()
    }
  }

  const formattedCurrent = String(selectedIndex + 1).padStart(2, '0')
  const formattedTotal = String(items.length).padStart(2, '0')

  return (
    <section
      aria-roledescription="carousel"
      aria-label={labels.carouselAria}
      onKeyDown={handleKeyDown}
      className="space-y-4"
    >
      {/* Embla viewport — zero CLS because CSS flex basis matches SSR layout */}
      <div ref={emblaRef} className="overflow-hidden cursor-grab active:cursor-grabbing">
        <div className="-ml-4 flex items-stretch">
          {items.map((rec) => {
            const paragraphs = rec.quote.split('\n\n')
            const isLong = rec.quote.length > CAROUSEL_LONG_QUOTE_THRESHOLD

            return (
              <div key={rec.id} className="flex min-w-0 shrink-0 grow-0 basis-full pl-4 sm:basis-1/2 lg:basis-1/3">
                <article className="flex h-full w-full select-none flex-col justify-between gap-4 rounded-xl border border-border/75 bg-surface-subtle/45 p-5">
                  <div className="space-y-2.5">
                    {showOriginalBadge ? (
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        {labels.originalBadge}
                      </p>
                    ) : null}

                    <blockquote className="line-clamp-4 space-y-2.5 text-xs leading-relaxed text-foreground/85 sm:text-[13px]">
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
                        onClick={() => setActiveRec(rec)}
                        className="font-mono text-[11px] font-normal text-muted-foreground hover:bg-transparent hover:text-brand-accent"
                      >
                        <span>{labels.readMore}</span>
                      </Button>
                    ) : null}
                  </div>

                  <footer className="border-t border-border/55 pt-3.5">
                    <div className="flex min-h-[4.75rem] items-center gap-3">
                      <RecommendationAvatar
                        authorName={rec.authorName}
                        avatarPath={rec.avatarPath}
                        sizeClass="h-9 w-9"
                        px={40}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate text-sm font-semibold tracking-tight text-foreground">
                          {rec.authorName}
                        </p>
                        <p className="line-clamp-2 text-xs leading-snug text-muted-foreground">{rec.authorRole}</p>
                        <p className="truncate pt-0.5 font-mono text-[11px] text-brand-accent">
                          {rec.relationshipLabel}
                          <span className="mx-1.5 text-border">·</span>
                          <span className="text-muted-foreground">{rec.dateLabel}</span>
                        </p>
                      </div>
                    </div>
                  </footer>
                </article>
              </div>
            )
          })}
        </div>
      </div>

      {/* Carousel controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {formattedCurrent} / {formattedTotal}
          </span>

          <div className="flex items-center gap-1.5">
            {items.map((rec, index) => {
              const isActive = index === selectedIndex
              const label = labels.goToSlideLabels[index] ?? `${index + 1}`
              return (
                <Button
                  key={rec.id}
                  type="button"
                  variant="ghost"
                  size="inline"
                  aria-label={label}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => emblaApi?.scrollTo(index)}
                  className={`h-1.5 rounded-full p-0 transition-all hover:bg-brand-accent/70 ${
                    isActive ? 'w-6 bg-brand-accent' : 'w-2 bg-border hover:bg-muted-foreground/60'
                  }`}
                />
              )
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">{labels.dragHint}</span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={labels.prevSlide}
              onClick={handlePrev}
              className="h-8 w-8 rounded-full"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={labels.nextSlide}
              onClick={handleNext}
              className="h-8 w-8 rounded-full"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Single controlled full-quote modal keeping carousel cards uniform in height */}
      <RecommendationQuoteDialog
        activeRec={activeRec}
        showOriginalBadge={showOriginalBadge}
        linkedinAllUrl={linkedinAllUrl}
        labels={labels}
        onClose={() => setActiveRec(null)}
      />
    </section>
  )
}
