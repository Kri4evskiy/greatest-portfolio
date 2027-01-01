'use client'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui'
import Image from 'next/image'
import { TrackedRecommendationLink } from './endorsements-islands'

export interface RecommendationCarouselItem {
  id: string
  authorName: string
  authorRole: string
  relationshipLabel: string
  dateLabel: string
  avatarPath?: string | undefined
  quote: string
}

function getAuthorInitials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase()
}

export function RecommendationAvatar({
  authorName,
  avatarPath,
  sizeClass,
  px,
}: {
  authorName: string
  avatarPath?: string | undefined
  sizeClass: string
  px: number
}) {
  if (avatarPath) {
    return (
      <Image
        src={avatarPath}
        alt={authorName}
        width={px}
        height={px}
        unoptimized
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-1 ring-border/70`}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full bg-surface-elevated font-mono text-[11px] font-medium text-muted-foreground ring-1 ring-border/70`}
    >
      {getAuthorInitials(authorName)}
    </span>
  )
}

export interface RecommendationQuoteDialogProps {
  activeRec: RecommendationCarouselItem | null
  showOriginalBadge: boolean
  linkedinAllUrl: string
  labels: {
    originalBadge: string
    verifyAllOnLinkedIn: string
    closeDialog: string
  }
  onClose: () => void
}

export function RecommendationQuoteDialog({
  activeRec,
  showOriginalBadge,
  linkedinAllUrl,
  labels,
  onClose,
}: RecommendationQuoteDialogProps) {
  return (
    <Dialog
      open={activeRec !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-w-xl" closeLabel={labels.closeDialog}>
        {activeRec ? (
          <>
            <DialogHeader className="flex-row items-start gap-3.5 space-y-0 pr-6">
              <RecommendationAvatar
                authorName={activeRec.authorName}
                avatarPath={activeRec.avatarPath}
                sizeClass="h-11 w-11"
                px={44}
              />
              <div className="min-w-0 space-y-1">
                <DialogTitle>{activeRec.authorName}</DialogTitle>
                <DialogDescription className="text-xs leading-snug">{activeRec.authorRole}</DialogDescription>
                <p className="font-mono text-[11px] text-brand-accent">
                  {activeRec.relationshipLabel}
                  <span className="mx-1.5 text-border">·</span>
                  <span className="text-muted-foreground">{activeRec.dateLabel}</span>
                  {showOriginalBadge ? (
                    <>
                      <span className="mx-1.5 text-border">·</span>
                      <span className="text-muted-foreground">{labels.originalBadge}</span>
                    </>
                  ) : null}
                </p>
              </div>
            </DialogHeader>

            <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1 text-sm leading-relaxed text-foreground/90">
              {activeRec.quote.split('\n\n').map((paragraph) => (
                <p key={paragraph} className="whitespace-pre-line">
                  {paragraph}
                </p>
              ))}
            </div>

            <div className="flex justify-end border-t border-border/55 pt-3.5">
              <TrackedRecommendationLink
                href={linkedinAllUrl}
                label={labels.verifyAllOnLinkedIn}
                source="home_endorsements"
              />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
