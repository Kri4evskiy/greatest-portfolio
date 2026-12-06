import { z } from 'zod'

export const RoleEnum = z.enum(['GUEST', 'USER', 'ADMIN'])
export type Role = z.infer<typeof RoleEnum>

/** Single Source of Truth runtime role constants (avoids raw 'GUEST' | 'USER' | 'ADMIN' literals). */
export const ROLES = RoleEnum.enum
