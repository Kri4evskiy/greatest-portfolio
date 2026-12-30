'use client'

import { Collapsible, CollapsibleContent, CollapsibleTrigger, HairlineRowButton } from '@repo/ui'
import { ChevronDown } from 'lucide-react'
import { type ReactNode, useState } from 'react'

interface EarlierRolesDisclosureProps {
  showLabel: string
  hideLabel: string
  children: ReactNode
}

export function EarlierRolesDisclosure({ showLabel, hideLabel, children }: EarlierRolesDisclosureProps) {
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <HairlineRowButton className="group flex items-center justify-between gap-3 border-b border-border/60 font-mono text-xs text-muted-foreground hover:text-foreground">
          <span>{open ? hideLabel : showLabel}</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-brand-accent' : ''}`}
          />
        </HairlineRowButton>
      </CollapsibleTrigger>

      <CollapsibleContent className="divide-y divide-border/60 border-b border-border/60">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
