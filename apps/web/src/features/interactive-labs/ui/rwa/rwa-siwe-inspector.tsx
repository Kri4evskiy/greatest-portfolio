'use client'

import { API_ENDPOINTS, type SiweVerifyResponse, SiweVerifyResponseSchema } from '@repo/shared-schemas'
import { Badge, Button } from '@repo/ui'
import { CheckCircle2, XCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'

type SiweSamplePreset = 'valid' | 'expired' | 'custom'

function buildSampleSiweMessage(expired: boolean): string {
  const now = Date.now()
  const issuedAt = new Date(now - 60_000).toISOString()
  const expiration = new Date(expired ? now - 30_000 : now + 3_600_000).toISOString()
  const host = typeof window !== 'undefined' ? window.location.host : 'greatest-workfolio.vercel.app'
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://greatest-workfolio.vercel.app'

  return [
    `${host} wants you to sign in with your Ethereum account:`,
    '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    '',
    'Read-only RWA Analytics Lab EIP-4361 inspection (0 transactions, 0 gas).',
    '',
    `URI: ${origin}/lab/rwa-onchain-explorer`,
    'Version: 1',
    'Chain ID: 11155111',
    'Nonce: 9f4c2a7e1b8d3056',
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expiration}`,
  ].join('\n')
}

export function RwaSiweInspector() {
  const t = useTranslations('EngineeringLab.rwa')

  const [preset, setPreset] = useState<SiweSamplePreset>('valid')
  const [siweMessage, setSiweMessage] = useState<string>(() => buildSampleSiweMessage(false))
  const [siweResult, setSiweResult] = useState<SiweVerifyResponse | null>(null)
  const [siweError, setSiweError] = useState<string | null>(null)
  const [isVerifying, setIsVerifying] = useState<boolean>(false)

  const handleLoadSample = (nextPreset: 'valid' | 'expired') => {
    setPreset(nextPreset)
    setSiweMessage(buildSampleSiweMessage(nextPreset === 'expired'))
    setSiweResult(null)
    setSiweError(null)
  }

  const handleVerifySiwe = async () => {
    setIsVerifying(true)
    setSiweError(null)
    try {
      const expectedDomain = typeof window !== 'undefined' ? window.location.host : 'greatest-workfolio.vercel.app'
      const result = await apiClient.post(API_ENDPOINTS.labRwaVerifySiwe, SiweVerifyResponseSchema, {
        message: siweMessage,
        expectedDomain,
      })
      setSiweResult(result)
    } catch (error) {
      setSiweResult(null)
      if (error instanceof ApiClientError && error.status === 429) {
        setSiweError(t('rateLimited'))
      } else {
        setSiweError(t('siweError'))
      }
    } finally {
      setIsVerifying(false)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{t('siweTitle')}</h2>
          <p className="text-xs text-muted-foreground">{t('siweDescription')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={preset === 'valid' ? 'secondary' : 'outline'}
            onClick={() => handleLoadSample('valid')}
          >
            {t('siweLoadValid')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={preset === 'expired' ? 'secondary' : 'outline'}
            onClick={() => handleLoadSample('expired')}
          >
            {t('siweLoadExpired')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={isVerifying}
            onClick={() => void handleVerifySiwe()}
          >
            {isVerifying ? t('verifying') : t('siweVerifyCta')}
          </Button>
        </div>
      </div>

      <textarea
        aria-label={t('siweTitle')}
        value={siweMessage}
        onChange={(event) => {
          setPreset('custom')
          setSiweMessage(event.target.value)
          setSiweResult(null)
          setSiweError(null)
        }}
        rows={7}
        className="w-full rounded-lg border border-input bg-background p-3 font-mono text-xs leading-relaxed text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring/40"
      />

      {siweError ? (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 font-mono text-xs text-destructive">
          <XCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{siweError}</span>
        </div>
      ) : null}

      {siweResult ? (
        <div className="space-y-2.5 rounded-lg border border-border/70 bg-surface-subtle/40 p-3">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold">
            {siweResult.valid ? (
              <>
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-success" />
                <span className="text-success">{t('siweStatusValid')}</span>
              </>
            ) : (
              <>
                <XCircle aria-hidden="true" className="h-4 w-4 text-destructive" />
                <span className="text-destructive">{siweResult.errorReason ?? t('siweStatusInvalid')}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
            {(
              [
                ['formatValid', 'EIP-4361 Format'],
                ['addressValid', 'ETH Address'],
                ['domainMatches', 'Domain Match'],
                ['versionValid', 'Version 1'],
                ['notExpired', 'Not Expired'],
              ] as const
            ).map(([key, label]) => (
              <Badge key={key} variant={siweResult.checks[key] ? 'secondary' : 'outline'}>
                {siweResult.checks[key] ? '✓' : '✗'} {label}
              </Badge>
            ))}
          </div>
          {siweResult.parsed ? (
            <div className="grid gap-1.5 border-t border-border/60 pt-2 font-mono text-[11px] text-muted-foreground sm:grid-cols-3">
              <span className="truncate">Domain: {siweResult.parsed.domain}</span>
              <span>Chain ID: {siweResult.parsed.chainId}</span>
              <span className="truncate">Nonce: {siweResult.parsed.nonce}</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
