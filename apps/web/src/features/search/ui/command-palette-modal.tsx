'use client'

import type { SupportedLocale } from '@repo/shared-schemas'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@repo/ui'
import { Hash, Loader2, Lock, Search, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { useCommandPaletteController } from '../hooks/use-command-palette-controller'
import { ArticlePaletteRow, PaletteSectionHeader, QuickActionPaletteRow } from './command-palette-item'

interface CommandPaletteModalProps {
  locale: SupportedLocale
}

export function CommandPaletteModal({ locale }: CommandPaletteModalProps) {
  const t = useTranslations('KnowledgeBase')
  const {
    isOpen,
    query,
    setActiveIndex,
    isUnlocked,
    topTags,
    isLoadingIndex,
    filteredEntries,
    safeActiveIndex,
    activeEntry,
    isActiveEntryLocked,
    inputRef,
    listContainerRef,
    closePalette,
    openAuthModal,
    updateQuery,
    executeEntry,
    handleInputKeyDown,
  } = useCommandPaletteController(locale)

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) closePalette()
      }}
    >
      <DialogContent
        hideCloseButton
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          inputRef.current?.focus()
        }}
        className="top-[10dvh] flex max-h-[80dvh] w-[calc(100%-1.5rem)] max-w-2xl translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-border/80 bg-surface-elevated p-0 shadow-2xl sm:top-[12dvh]"
      >
        <DialogTitle className="sr-only">{t('cmdPlaceholder')}</DialogTitle>
        <DialogDescription className="sr-only">{t('cmdHintNavigate')}</DialogDescription>

        {/* Search Input Header */}
        <div className="flex shrink-0 items-center gap-2.5 border-b border-border/70 px-3.5 py-3 sm:px-4">
          {isLoadingIndex ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-accent" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-brand-accent" />
          )}
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls="command-palette-listbox"
            aria-autocomplete="list"
            aria-activedescendant={activeEntry ? `command-palette-option-${safeActiveIndex}` : undefined}
            value={query}
            onChange={(e) => updateQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={t('cmdPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-hidden sm:text-sm"
          />
          {query ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => updateQuery('')}
              className="h-6 w-6 text-muted-foreground hover:text-foreground"
              aria-label={t('cmdClearSearch')}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={closePalette}
            className="h-6 border-border/70 bg-surface-subtle/70 px-1.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
          >
            ESC
          </Button>
        </div>

        {/* Quick #Tag Chips */}
        {topTags.length > 0 ? (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border/60 bg-surface-subtle/50 px-3.5 py-2.5 sm:px-4">
            <Hash className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {topTags.slice(0, 10).map(({ tag }) => {
              const tagQuery = `#${tag}`
              const isSelectedTag = query.trim().toLowerCase() === tagQuery
              return (
                <Button
                  key={tag}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={isSelectedTag}
                  onClick={() => updateQuery(isSelectedTag ? '' : tagQuery)}
                  className={`h-6 shrink-0 rounded-md px-2 font-mono text-[11px] ${
                    isSelectedTag
                      ? 'border-brand-accent/55 bg-brand-accent/12 font-medium text-brand-accent hover:border-brand-accent hover:bg-brand-accent/15 hover:text-brand-accent'
                      : 'border-border/75 bg-background font-normal text-muted-foreground hover:border-brand-accent/45 hover:text-foreground'
                  }`}
                >
                  #{tag}
                </Button>
              )
            })}
          </div>
        ) : null}

        {/* Auth Unlock Banner */}
        {!isUnlocked ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-warning/25 bg-warning/5 px-3.5 py-2 sm:px-4">
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="h-3.5 w-3.5 shrink-0 text-warning" />
              <span className="truncate">{t('cmdGuestUnlockBanner')}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                closePalette()
                openAuthModal(APP_ROUTES.knowledgeBase)
              }}
              className="h-6 shrink-0 gap-1 border-warning/40 bg-background px-2 font-mono text-[10px] text-warning hover:bg-warning/10 hover:text-warning"
            >
              <Lock className="h-2.5 w-2.5" />
              <span>{t('unlockInPlaceCta')}</span>
            </Button>
          </div>
        ) : null}

        {/* Results List */}
        <div
          ref={listContainerRef}
          id="command-palette-listbox"
          role="listbox"
          aria-label={t('cmdArticlesHeading')}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 [scrollbar-gutter:stable] sm:p-2.5"
        >
          {filteredEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground sm:text-sm">{t('cmdEmpty')}</div>
          ) : (
            <div className="space-y-1">
              {filteredEntries.map((entry, idx) => {
                const isSelected = idx === safeActiveIndex
                const prevEntry = idx > 0 ? filteredEntries[idx - 1] : undefined
                const showSectionHeader = !prevEntry || prevEntry.section !== entry.section

                return (
                  <div key={entry.id}>
                    {showSectionHeader ? <PaletteSectionHeader section={entry.section} /> : null}
                    {entry.kind === 'quick-action' ? (
                      <QuickActionPaletteRow
                        entry={entry}
                        index={idx}
                        isSelected={isSelected}
                        onHover={() => setActiveIndex(idx)}
                        onSelect={() => executeEntry(entry)}
                      />
                    ) : (
                      <ArticlePaletteRow
                        entry={entry}
                        index={idx}
                        locale={locale}
                        isSelected={isSelected}
                        isUnlocked={isUnlocked}
                        onHover={() => setActiveIndex(idx)}
                        onSelect={() => executeEntry(entry)}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Keyboard Hints Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-border/60 bg-surface-subtle/50 px-4 py-2 font-mono text-[10px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span>{t('cmdHintNavigate')}</span>
            <span className={isActiveEntryLocked ? 'text-warning' : undefined}>
              {isActiveEntryLocked ? t('cmdHintUnlock') : t('cmdHintOpen')}
            </span>
            <span>{t('cmdHintClose')}</span>
          </div>
          <span>Ctrl+K / ⌘K</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
