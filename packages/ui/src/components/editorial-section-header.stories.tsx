import type { Meta, StoryObj } from '@storybook/react'
import { ArrowUpRight } from 'lucide-react'
import { Button } from './button'
import { EditorialSectionHeader } from './editorial-section-header'

const meta: Meta<typeof EditorialSectionHeader> = {
  title: 'Workfolio UI/EditorialSectionHeader',
  component: EditorialSectionHeader,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof EditorialSectionHeader>

export const Default: Story = {
  args: {
    indexLabel: '01 / CAPABILITIES',
    title: 'Core engineering stack',
    description:
      'Production TypeScript systems built for strict type-safety, predictable latency, and clean boundaries.',
  },
}

export const WithActionSlot: Story = {
  render: () => (
    <EditorialSectionHeader
      indexLabel="02 / SELECTED ARCHITECTURE"
      title="Featured systems & case studies"
      description="High-leverage engineering work across FinTech, high-load e-commerce, and monorepo platforms."
      action={
        <Button variant="outline" size="sm" className="gap-1.5 font-mono text-xs">
          <span>All 16+ notes</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Button>
      }
    />
  ),
}
