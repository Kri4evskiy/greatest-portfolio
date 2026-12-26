'use client'

import { useEffect } from 'react'

/**
 * Closes a non-modal floating sheet on `Escape` only when no higher-layer
 * Radix popover/select or `aria-modal="true"` dialog (e.g. `AuthModal`) owns the key.
 */
export function useSheetEscapeClose(isOpen: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return
      }
      if (document.querySelector('[data-popover-content], [data-radix-popper-content-wrapper]')) {
        return
      }
      if (document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 0) {
        return
      }
      onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])
}
