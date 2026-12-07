import type { Meta, StoryObj } from '@storybook/react'
import { Button } from './button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from './field'
import { Input } from './input'

const meta: Meta<typeof Field> = {
  title: 'Workfolio UI/Field',
  component: Field,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof Field>

export const Default: Story = {
  render: () => (
    <div className="max-w-sm">
      <Field>
        <FieldLabel htmlFor="story-email">Email address</FieldLabel>
        <Input id="story-email" type="email" placeholder="architect@workfolio.dev" />
      </Field>
    </div>
  ),
}

export const RequiredWithDescription: Story = {
  render: () => (
    <div className="max-w-sm">
      <Field>
        <FieldLabel htmlFor="story-handle" required>
          Workspace handle
        </FieldLabel>
        <Input
          id="story-handle"
          defaultValue="workfolio-core"
          aria-describedby="story-handle-desc"
          placeholder="team-slug"
        />
        <FieldDescription id="story-handle-desc">
          Used in public URLs. Lowercase letters, numbers, and hyphens only.
        </FieldDescription>
      </Field>
    </div>
  ),
}

export const InvalidWithError: Story = {
  render: () => (
    <div className="max-w-sm">
      <Field invalid>
        <FieldLabel htmlFor="story-invalid-email" required>
          Email address
        </FieldLabel>
        <Input
          id="story-invalid-email"
          type="email"
          defaultValue="invalid-email"
          aria-invalid="true"
          aria-describedby="story-invalid-email-error"
        />
        <FieldError id="story-invalid-email-error">Please enter a valid email address.</FieldError>
      </Field>
    </div>
  ),
}

export const LabelWithActionSlot: Story = {
  render: () => (
    <div className="max-w-sm">
      <FieldGroup>
        <Field>
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="story-action-password">Password</FieldLabel>
            <Button type="button" variant="link" size="inline" className="text-[11px] text-muted-foreground">
              Forgot password?
            </Button>
          </div>
          <Input id="story-action-password" type="password" placeholder="••••••••" />
        </Field>
      </FieldGroup>
    </div>
  ),
}
