'use client'

import { Button } from '@repo/ui'
import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface CopyEmailButtonProps {
  email: string
  copyLabel: string
  copiedLabel: string
  className?: string | undefined
  showEmail?: boolean | undefined
  onCopied?: (() => void) | undefined
}

export function CopyEmailButton({
  email,
  copyLabel,
  copiedLabel,
  className,
  showEmail = true,
  onCopied,
}: CopyEmailButtonProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(email)
      setCopied(true)
      onCopied?.()
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
      timerRef.current = setTimeout(() => {
        setCopied(false)
      }, 2000)
    } catch {
      // Clipboard API may be unavailable in insecure contexts; fallback silently
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="inline"
      onClick={() => void handleCopy()}
      aria-label={copied ? copiedLabel : `${copyLabel}: ${email}`}
      className={`font-normal hover:bg-transparent hover:text-foreground ${
        className ?? 'gap-1.5 text-muted-foreground'
      }`}
    >
      {showEmail ? <span className="truncate font-mono">{email}</span> : null}
      {copied ? (
        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium text-success">
          <Check className="h-3 w-3" />
          <span>{copiedLabel}</span>
        </span>
      ) : (
        <Copy className="h-3 w-3 shrink-0 opacity-70" />
      )}
    </Button>
  )
}
