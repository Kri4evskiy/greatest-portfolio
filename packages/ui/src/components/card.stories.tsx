import type { Meta, StoryObj } from '@storybook/react'
import { Badge } from './badge'
import { Card, CardButton, CardContent, CardDescription, CardHeader, CardTitle } from './card'

const meta: Meta<typeof Card> = {
  title: 'Workfolio UI/Card',
  component: Card,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof Card>

export const ProjectCaseStudy: Story = {
  render: () => (
    <Card className="max-w-md" variant="default">
      <CardHeader>
        <div className="flex items-center justify-between">
          <Badge variant="core">Full-Stack Monorepo</Badge>
          <span className="text-xs text-muted-foreground">ADR #1–#17</span>
        </div>
        <CardTitle className="mt-2">Enterprise Portfolio & Knowledge Base</CardTitle>
        <CardDescription>
          Next.js App Router, NestJS, Prisma, Microservices SSE & Offline-First IndexedDB cache.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">
          Built with strict TypeScript, Biome.js, and zero-runtime overhead UI primitives.
        </p>
      </CardContent>
    </Card>
  ),
}

export const SubtleSurface: Story = {
  render: () => (
    <Card className="max-w-md" variant="subtle">
      <CardHeader>
        <CardTitle>Subtle Editorial Surface</CardTitle>
        <CardDescription>Uses --surface-subtle token for secondary recessed blocks.</CardDescription>
      </CardHeader>
    </Card>
  ),
}

export const ElevatedSurface: Story = {
  render: () => (
    <Card className="max-w-md" variant="elevated">
      <CardHeader>
        <CardTitle>Elevated Surface</CardTitle>
        <CardDescription>Uses --surface-elevated token for floating cards and modals.</CardDescription>
      </CardHeader>
    </Card>
  ),
}

export const InteractiveCardButton: Story = {
  render: () => (
    <CardButton className="max-w-md p-5" variant="default">
      <div className="space-y-1.5">
        <Badge variant="success">Clickable Card</Badge>
        <p className="text-base font-semibold tracking-tight text-foreground">WebP Diagram Zoom Preview</p>
        <p className="text-xs text-muted-foreground">
          Dedicated interactive card button with unified keyboard focus ring and hover elevation.
        </p>
      </div>
    </CardButton>
  ),
}
