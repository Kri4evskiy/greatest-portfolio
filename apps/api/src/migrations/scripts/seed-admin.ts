import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnvFile } from 'node:process'
import { PrismaPg } from '@prisma/adapter-pg'
import { NormalizedEmailSchema, ROLES } from '@repo/shared-schemas'
import { Pool } from 'pg'
import { hashPassword } from '../../common/utils/password.util.js'
import { extractPostgresSchema } from '../../config/database.config.js'
import { PrismaClient } from '../../generated/prisma/client.js'

for (const envPath of [
  resolve(import.meta.dirname, '../../../.env'),
  resolve(import.meta.dirname, '../../../../../.env'),
]) {
  if (existsSync(envPath)) {
    loadEnvFile(envPath)
  }
}

const MIN_ADMIN_PASSWORD_LENGTH = 16

/**
 * Idempotent CLI script to create or promote the portfolio owner's ADMIN account.
 * Reads credentials strictly from environment variables (never hardcoded):
 * - `DIRECT_URL` (preferred for Neon migrations/CLI) or `DATABASE_URL`
 * - `ADMIN_EMAIL`
 * - `ADMIN_PASSWORD` (minimum 16 characters)
 * - `ADMIN_FIRST_NAME` (optional, default: Stanislav)
 * - `ADMIN_LAST_NAME` (optional, default: Krychevskyi)
 *
 * Usage: `pnpm --filter @repo/api seed:admin`
 */
async function runSeedAdmin(): Promise<void> {
  const connectionString = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim()
  if (!connectionString) {
    throw new Error('DIRECT_URL or DATABASE_URL environment variable is required to seed the ADMIN account.')
  }

  const parsedEmail = NormalizedEmailSchema.safeParse(process.env.ADMIN_EMAIL)
  if (!parsedEmail.success) {
    throw new Error('ADMIN_EMAIL environment variable must be a valid email address.')
  }

  const adminPassword = process.env.ADMIN_PASSWORD?.trim() ?? ''
  if (adminPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD environment variable must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters.`)
  }

  const firstName = process.env.ADMIN_FIRST_NAME?.trim() || 'Stanislav'
  const lastName = process.env.ADMIN_LAST_NAME?.trim() || 'Krychevskyi'

  const passwordHash = await hashPassword(adminPassword)
  const now = new Date()

  const pool = new Pool({ connectionString })
  const schema = extractPostgresSchema(connectionString)
  const adapter = schema ? new PrismaPg(pool, { schema }) : new PrismaPg(pool)
  const prisma = new PrismaClient({ adapter })

  await prisma.$connect()

  try {
    const adminUser = await prisma.user.upsert({
      where: { email: parsedEmail.data },
      update: {
        role: ROLES.ADMIN,
        firstName,
        lastName,
        passwordHash,
        emailVerifiedAt: now,
        passwordChangedAt: now,
      },
      create: {
        email: parsedEmail.data,
        firstName,
        lastName,
        passwordHash,
        role: ROLES.ADMIN,
        emailVerifiedAt: now,
      },
    })

    console.info(`Seeded ADMIN account (id=${adminUser.id}, role=${adminUser.role}, verified=true).`)
  } finally {
    await prisma.$disconnect()
    await pool.end()
  }
}

runSeedAdmin().catch((error: unknown) => {
  console.error('ADMIN seed failed:', error instanceof Error ? error.message : String(error))
  process.exit(1)
})
