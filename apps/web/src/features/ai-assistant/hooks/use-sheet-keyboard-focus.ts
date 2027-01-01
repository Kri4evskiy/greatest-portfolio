'use client'

import { type RefObject, useEffect } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function hasHigherLayerOverlay(): boolean {
  if (document.querySelector('[data-popover-content]')) {
    return true
  }
  const popperWrappers = document.querySelectorAll('[data-radix-popper-content-wrapper]')
  for (const wrapper of popperWrappers) {
    if (!wrapper.querySelector('[data-tooltip-content]')) {
      return true
    }
  }
  return document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 0
}

function isMobileViewport(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 639px)').matches
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
  return candidates.filter((el) => {
    if (el.closest('[hidden], [aria-hidden="true"]')) {
      return false
    }
    const style = window.getComputedStyle(el)
    return style.display !== 'none' && style.visibility !== 'hidden'
  })
}

/**
 * Manages keyboard UX for a non-modal floating sheet without locking page scroll:
 * - Moves initial focus into the sheet on open (`textarea` on desktop, container on mobile to avoid soft-keyboard jump).
 * - Cycles `Tab` / `Shift+Tab` inside the sheet whenever focus is inside it (or unconditionally on mobile backdrop).
 * - Closes on `Escape`, yielding cleanly whenever a Radix popover or `aria-modal="true"` dialog owns the top layer.
 */
export function useSheetKeyboardFocus(
  isOpen: boolean,
  sheetRef: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const rafId = window.requestAnimationFrame(() => {
      const sheet = sheetRef.current
      if (!sheet || sheet.contains(document.activeElement)) {
        return
      }
      if (isMobileViewport()) {
        sheet.focus({ preventScroll: true })
        return
      }
      const textarea = sheet.querySelector<HTMLTextAreaElement>('textarea:not([disabled])')
      if (textarea) {
        textarea.focus({ preventScroll: true })
      } else {
        sheet.focus({ preventScroll: true })
      }
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [isOpen, sheetRef])

  useEffect(() => {
    if (!isOpen) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || hasHigherLayerOverlay()) {
        return
      }

      if (event.key === 'Escape') {
        onClose()
        return
      }

      if (event.key !== 'Tab') {
        return
      }

      const sheet = sheetRef.current
      if (!sheet) {
        return
      }

      const active = document.activeElement
      const focusInsideSheet = active instanceof HTMLElement && sheet.contains(active)
      if (!focusInsideSheet && !isMobileViewport()) {
        return
      }

      const focusables = getFocusableElements(sheet)
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (!first || !last) {
        event.preventDefault()
        sheet.focus({ preventScroll: true })
        return
      }

      if (!focusInsideSheet || active === sheet) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
        return
      }

      if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, sheetRef, onClose])
}
