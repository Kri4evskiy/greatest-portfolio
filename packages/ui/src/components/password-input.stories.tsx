import type { Meta, StoryObj } from '@storybook/react'
import { PasswordInput } from './password-input'

const meta: Meta<typeof PasswordInput> = {
  title: 'Workfolio UI/PasswordInput',
  component: PasswordInput,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof PasswordInput>

export const Default: Story = {
  render: () => (
    <div className="max-w-sm">
      <PasswordInput placeholder="Enter password..." />
    </div>
  ),
}

export const MatchedValid: Story = {
  render: () => (
    <div className="max-w-sm">
      <PasswordInput defaultValue="StrongPass99!" isValid />
    </div>
  ),
}

export const Invalid: Story = {
  render: () => (
    <div className="max-w-sm">
      <PasswordInput defaultValue="123" aria-invalid="true" />
    </div>
  ),
}

export const Disabled: Story = {
  render: () => (
    <div className="max-w-sm">
      <PasswordInput defaultValue="LockedSecret1!" disabled />
    </div>
  ),
}
