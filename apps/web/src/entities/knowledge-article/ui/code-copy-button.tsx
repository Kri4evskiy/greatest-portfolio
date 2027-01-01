'use client'

import { Button } from '@repo/ui'
import { Check, Copy } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

export function CodeCopyButton({ code }: { code: string }) {
  const t = useTranslations('KnowledgeBase')
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      setCopied(true)
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        setCopied(false)
      }, 1800)
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void handleCopy()}
      aria-label={copied ? t('copiedCode') : t('copyCode')}
      className="h-auto gap-1 rounded-sm border-code-border bg-background/80 px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground hover:border-brand-accent/45 hover:bg-accent hover:text-foreground"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-success" />
          <span className="text-success">{t('copiedCode')}</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" />
          <span>{t('copyCode')}</span>
        </>
      )}
    </Button>
  )
}
