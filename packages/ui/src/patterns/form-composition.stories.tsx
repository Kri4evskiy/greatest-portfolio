import type { Meta, StoryObj } from '@storybook/react'
import { Loader2 } from 'lucide-react'
import * as React from 'react'
import { Button } from '../components/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '../components/field'
import { Input } from '../components/input'
import { PasswordInput } from '../components/password-input'
import { Tabs, TabsList, TabsTrigger } from '../components/tabs'

function AuthFormRecipeDemo({
  initialErrors = false,
  isSubmitting = false,
}: {
  readonly initialErrors?: boolean
  readonly isSubmitting?: boolean
}) {
  const [tab, setTab] = React.useState<'signin' | 'signup'>('signup')
  const [password, setPassword] = React.useState(initialErrors ? '123' : 'StrongPass99!')
  const [confirm, setConfirm] = React.useState(initialErrors ? 'different' : 'StrongPass99!')

  const passwordsMatch = password.length >= 5 && confirm.length >= 5 && password === confirm
  const showMismatch = initialErrors || (confirm.length > 0 && confirm !== password)

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader className="text-center">
        <CardTitle>{tab === 'signin' ? 'Sign in to Workfolio' : 'Create your account'}</CardTitle>
        <CardDescription>
          Accessible form composition built strictly with @repo/ui Field, Input, PasswordInput, Button, and Tabs.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'signin' | 'signup')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="signin">Sign In</TabsTrigger>
            <TabsTrigger value="signup">Sign Up</TabsTrigger>
          </TabsList>
        </Tabs>

        <form onSubmit={(e) => e.preventDefault()} noValidate>
          <FieldGroup>
            <Field invalid={initialErrors}>
              <FieldLabel htmlFor="recipe-email" required>
                Email
              </FieldLabel>
              <Input
                id="recipe-email"
                type="email"
                disabled={isSubmitting}
                defaultValue={initialErrors ? 'not-an-email' : 'architect@workfolio.dev'}
                aria-invalid={initialErrors || undefined}
                aria-describedby={initialErrors ? 'recipe-email-error' : 'recipe-email-desc'}
                placeholder="you@domain.com"
              />
              {initialErrors ? (
                <FieldError id="recipe-email-error">Enter a valid email address.</FieldError>
              ) : (
                <FieldDescription id="recipe-email-desc">
                  Used strictly for authentication and account recovery.
                </FieldDescription>
              )}
            </Field>

            <Field invalid={initialErrors}>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="recipe-password" required>
                  Password
                </FieldLabel>
                {tab === 'signin' ? (
                  <Button type="button" variant="link" size="inline" className="text-[11px] text-muted-foreground">
                    Forgot password?
                  </Button>
                ) : null}
              </div>
              <PasswordInput
                id="recipe-password"
                disabled={isSubmitting}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                isValid={tab === 'signup' && passwordsMatch}
                aria-invalid={initialErrors || undefined}
                aria-describedby={initialErrors ? 'recipe-password-error' : undefined}
              />
              {initialErrors ? (
                <FieldError id="recipe-password-error">Password must be at least 5 characters.</FieldError>
              ) : null}
            </Field>

            {tab === 'signup' ? (
              <Field invalid={showMismatch}>
                <FieldLabel htmlFor="recipe-confirm" required>
                  Confirm password
                </FieldLabel>
                <PasswordInput
                  id="recipe-confirm"
                  disabled={isSubmitting}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  isValid={passwordsMatch}
                  aria-invalid={showMismatch || undefined}
                  aria-describedby={showMismatch ? 'recipe-confirm-error' : undefined}
                />
                {showMismatch ? <FieldError id="recipe-confirm-error">Passwords do not match.</FieldError> : null}
              </Field>
            ) : null}

            <Button type="submit" disabled={isSubmitting} className="w-full gap-2">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isSubmitting ? 'Creating account...' : tab === 'signin' ? 'Sign In' : 'Create Account'}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

const meta: Meta<typeof AuthFormRecipeDemo> = {
  title: 'Patterns/Form Composition',
  component: AuthFormRecipeDemo,
  tags: ['autodocs'],
}

export default meta
type Story = StoryObj<typeof AuthFormRecipeDemo>

export const MatchedValidState: Story = {
  args: {
    initialErrors: false,
    isSubmitting: false,
  },
}

export const ValidationErrors: Story = {
  args: {
    initialErrors: true,
    isSubmitting: false,
  },
}

export const SubmittingState: Story = {
  args: {
    initialErrors: false,
    isSubmitting: true,
  },
}
