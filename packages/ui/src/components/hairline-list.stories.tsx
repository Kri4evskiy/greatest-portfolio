import type { Meta, StoryObj } from '@storybook/react'
import { ArrowUpRight } from 'lucide-react'
import { HairlineList, HairlineRow, HairlineRowButton } from './hairline-list'

const meta: Meta<typeof HairlineList> = {
  title: 'Workfolio UI/HairlineList',
  component: HairlineList,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof HairlineList>

const CAPABILITY_ROWS = [
  { label: 'Frontend', stack: 'Next.js 16 · React 19 Compiler · TypeScript 7 · Tailwind CSS v4 · TanStack Query' },
  { label: 'Backend', stack: 'NestJS 12 ESM · Prisma 7 · PostgreSQL 18 · Upstash Redis · SSE Microservices' },
  { label: 'Quality & DX', stack: 'Vitest 5 · Playwright POM · Biome 2 · Storybook 11 · GitHub Actions' },
]

export const CapabilitiesTable: Story = {
  render: () => (
    <HairlineList className="max-w-3xl">
      {CAPABILITY_ROWS.map((row) => (
        <HairlineRow key={row.label} className="grid gap-1.5 sm:grid-cols-[10rem_1fr] sm:items-baseline sm:gap-6">
          <span className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground">{row.label}</span>
          <span className="text-sm leading-relaxed text-foreground">{row.stack}</span>
        </HairlineRow>
      ))}
    </HairlineList>
  ),
}

export const InteractiveArchive: Story = {
  render: () => (
    <HairlineList className="max-w-3xl">
      <HairlineRow interactive asChild>
        <a href="#case-1" className="group flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-foreground">High-Load E-Commerce Storefront</p>
            <p className="font-mono text-xs text-muted-foreground">50k+ DAU · 10k+ SKU · Next.js · Redis</p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </a>
      </HairlineRow>
      <HairlineRow interactive asChild>
        <a href="#case-2" className="group flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-foreground">Multi-Tenant FinTech Workflow Builder</p>
            <p className="font-mono text-xs text-muted-foreground">XYFlow · Stripe Embedded · RBAC</p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </a>
      </HairlineRow>
    </HairlineList>
  ),
}

export const ActionButtonRows: Story = {
  render: () => (
    <HairlineList className="max-w-3xl">
      <HairlineRowButton inset className="group flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium text-foreground group-hover:text-brand-accent">Inspect Architecture ADR #04</p>
          <p className="font-mono text-xs text-muted-foreground">Edge Proxy · HS256 Web Crypto · Fail-Closed</p>
        </div>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </HairlineRowButton>
      <HairlineRowButton inset className="group flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium text-foreground group-hover:text-brand-accent">Open Live System Telemetry</p>
          <p className="font-mono text-xs text-muted-foreground">SSE Stream · Upstash Redis · FinOps</p>
        </div>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </HairlineRowButton>
    </HairlineList>
  ),
}
