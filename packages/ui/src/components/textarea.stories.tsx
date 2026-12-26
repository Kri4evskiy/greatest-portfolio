import type { Meta, StoryObj } from '@storybook/react'
import { Textarea } from './textarea'

const meta: Meta<typeof Textarea> = {
  title: 'Workfolio UI/Textarea',
  component: Textarea,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof Textarea>

export const Default: Story = {
  args: {
    placeholder: 'Ask about stack, 18 ADRs, commercial experience, or $0 cloud architecture...',
    variant: 'default',
    rows: 3,
  },
}

export const Subtle: Story = {
  args: {
    placeholder: 'Write a follow-up question...',
    variant: 'subtle',
    rows: 3,
  },
}

export const Invalid: Story = {
  args: {
    defaultValue: 'Too long or invalid input...',
    'aria-invalid': true,
    rows: 3,
  },
}

export const Valid: Story = {
  args: {
    defaultValue: 'Explain the Redis 6-key Lua quota script.',
    isValid: true,
    rows: 3,
  },
}

export const Disabled: Story = {
  args: {
    defaultValue: 'Read-only prompt preview',
    disabled: true,
    rows: 3,
  },
}
