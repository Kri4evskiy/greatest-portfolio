import type { Meta, StoryObj } from '@storybook/react'
import * as React from 'react'
import { SearchInput } from './search-input'

const meta: Meta<typeof SearchInput> = {
  title: 'Workfolio UI/SearchInput',
  component: SearchInput,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof SearchInput>

export const Default: Story = {
  render: () => {
    const [query, setQuery] = React.useState('')
    return (
      <div className="max-w-sm space-y-2">
        <SearchInput value={query} onValueChange={setQuery} placeholder="Search SKU code or product name..." />
        <p className="font-mono text-[11px] text-muted-foreground">Value: &quot;{query}&quot;</p>
      </div>
    )
  },
}

export const CompactWithValue: Story = {
  render: () => {
    const [query, setQuery] = React.useState('Aether')
    return (
      <div className="max-w-sm">
        <SearchInput
          value={query}
          onValueChange={setQuery}
          placeholder="Filter technologies..."
          className="h-8 text-xs"
        />
      </div>
    )
  },
}

export const Disabled: Story = {
  render: () => (
    <div className="max-w-sm">
      <SearchInput value="Read-only query" onValueChange={() => {}} disabled />
    </div>
  ),
}
