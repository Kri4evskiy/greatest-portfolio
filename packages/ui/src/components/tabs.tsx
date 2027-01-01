'use client'

import * as TabsPrimitive from '@radix-ui/react-tabs'
import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { cn } from '../lib/utils'

export const Tabs = TabsPrimitive.Root

const tabsListVariants = cva('inline-flex items-center text-muted-foreground', {
  variants: {
    variant: {
      pill: 'h-9 justify-center rounded-lg border border-border/60 bg-surface-subtle p-1',
      underline: 'w-full justify-start gap-5 border-b border-border/70 bg-transparent p-0',
    },
  },
  defaultVariants: {
    variant: 'pill',
  },
})

const tabsTriggerVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap text-xs font-medium transition-all focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        pill: 'rounded-md px-3 py-1 focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs',
        underline:
          'rounded-t-sm border-b-2 border-transparent px-1 pb-2.5 pt-1 text-muted-foreground hover:text-foreground focus-visible:bg-surface-subtle/90 focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-border data-[state=active]:border-brand-accent data-[state=active]:text-foreground',
      },
    },
    defaultVariants: {
      variant: 'pill',
    },
  },
)

export interface TabsListProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>,
    VariantProps<typeof tabsListVariants> {}

export const TabsList = React.forwardRef<React.ComponentRef<typeof TabsPrimitive.List>, TabsListProps>(
  ({ className, variant, ...props }, ref) => (
    <TabsPrimitive.List ref={ref} className={cn(tabsListVariants({ variant, className }))} {...props} />
  ),
)
TabsList.displayName = TabsPrimitive.List.displayName

export interface TabsTriggerProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>,
    VariantProps<typeof tabsTriggerVariants> {}

export const TabsTrigger = React.forwardRef<React.ComponentRef<typeof TabsPrimitive.Trigger>, TabsTriggerProps>(
  ({ className, variant, ...props }, ref) => (
    <TabsPrimitive.Trigger ref={ref} className={cn(tabsTriggerVariants({ variant, className }))} {...props} />
  ),
)
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

export const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('mt-3 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40', className)}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName
