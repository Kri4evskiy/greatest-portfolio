'use client'

import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@repo/ui'
import { ArrowUpRight, Eye } from 'lucide-react'
import Image from 'next/image'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'

interface TrackedCertificationsAllLinkProps {
  href: string
  label: string
  source: 'home_credentials' | 'cv_certifications'
  className?: string | undefined
}

export function TrackedCertificationsAllLink({ href, label, source, className }: TrackedCertificationsAllLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() =>
        trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
          certificationId: 'all',
          issuer: 'LinkedIn',
          action: 'linkedin_all',
          source,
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

interface CertificationActionControlProps {
  certificationId: string
  issuer: string
  title: string
  credentialId: string
  dateLabel: string
  source: 'home_credentials' | 'cv_certifications'
  verifyUrl?: string | undefined
  previewImagePath?: string | undefined
  verifyLabel: string
  previewLabel: string
  linkedinAllUrl: string
  linkedinAllLabel: string
  credentialIdLabel: string
}

export function CertificationActionControl({
  certificationId,
  issuer,
  title,
  credentialId,
  dateLabel,
  source,
  verifyUrl,
  previewImagePath,
  verifyLabel,
  previewLabel,
  linkedinAllUrl,
  linkedinAllLabel,
  credentialIdLabel,
}: CertificationActionControlProps) {
  if (!verifyUrl && !previewImagePath) {
    return null
  }

  return (
    <div className="flex shrink-0 items-center justify-end gap-4 print:hidden">
      {verifyUrl ? (
        <a
          href={verifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
              certificationId,
              issuer,
              action: 'verify',
              source,
            })
          }
          className="group inline-flex shrink-0 items-center gap-1 font-mono text-xs text-foreground transition-colors hover:text-brand-accent"
        >
          <span>{verifyLabel}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </a>
      ) : null}

      {previewImagePath ? (
        <Dialog
          onOpenChange={(open) => {
            if (open) {
              trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
                certificationId,
                issuer,
                action: 'preview',
                source,
              })
            }
          }}
        >
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="inline"
              className="group shrink-0 gap-1.5 font-mono text-xs font-normal text-foreground hover:bg-transparent hover:text-brand-accent"
            >
              <Eye className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-brand-accent" />
              <span>{previewLabel}</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {issuer} · {dateLabel} · {credentialIdLabel}: {credentialId}
              </DialogDescription>
            </DialogHeader>
            <Image
              src={previewImagePath}
              alt={`${title} — ${issuer}`}
              width={1400}
              height={1000}
              unoptimized
              className="h-auto max-h-[70vh] w-full rounded-lg border border-border/60 bg-background object-contain"
            />
            <div className="flex flex-wrap items-center justify-end gap-4">
              {verifyUrl ? (
                <a
                  href={verifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
                      certificationId,
                      issuer,
                      action: 'verify',
                      source,
                    })
                  }
                  className="group inline-flex shrink-0 items-center gap-1 font-mono text-xs text-foreground transition-colors hover:text-brand-accent"
                >
                  <span>{verifyLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                </a>
              ) : null}
              <TrackedCertificationsAllLink href={linkedinAllUrl} label={linkedinAllLabel} source={source} />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
