import type { Meta, StoryObj } from '@storybook/react'
import * as React from 'react'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from './select'

const meta: Meta<typeof Select> = {
  title: 'Workfolio UI/Select',
  component: Select,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof Select>

export const Default: Story = {
  render: () => {
    const [value, setValue] = React.useState('all')
    return (
      <div className="max-w-xs">
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger aria-label="Category filter">
            <SelectValue placeholder="Choose category..." />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Storefront</SelectLabel>
              <SelectItem value="all">All categories</SelectItem>
              <SelectItem value="electronics">Electronics</SelectItem>
              <SelectItem value="audio">Audio</SelectItem>
              <SelectItem value="compute">Compute</SelectItem>
            </SelectGroup>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>Infrastructure</SelectLabel>
              <SelectItem value="networking">Networking</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    )
  },
}

export const CompactSmall: Story = {
  render: () => (
    <div className="max-w-[12rem]">
      <Select defaultValue="price_desc">
        <SelectTrigger size="sm" aria-label="Sort products">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="id">Sort: SKU ID</SelectItem>
          <SelectItem value="price_asc">Price: Low → High</SelectItem>
          <SelectItem value="price_desc">Price: High → Low</SelectItem>
          <SelectItem value="stock_asc">Stock: Low → High</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
}

export const GhostInline: Story = {
  render: () => (
    <div className="max-w-xs rounded-xl border border-border/80 bg-background p-2">
      <Select defaultValue="auto">
        <SelectTrigger variant="ghost" size="xs" aria-label="Model selector">
          <SelectValue />
        </SelectTrigger>
        <SelectContent side="top" align="start">
          <SelectItem value="auto">Auto (Smart Fallback)</SelectItem>
          <SelectItem value="groq">Groq · Fast LPU</SelectItem>
          <SelectItem value="openrouter">OpenRouter · Free Pool</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
}

export const Disabled: Story = {
  render: () => (
    <div className="max-w-xs">
      <Select defaultValue="locked" disabled>
        <SelectTrigger aria-label="Disabled select">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="locked">Read-only option</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
}
