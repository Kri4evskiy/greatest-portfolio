import { createHash, timingSafeEqual } from 'node:crypto'
import { ForbiddenException, Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import {
  type GuestPassFormInput,
  type JwtSessionPayload,
  JwtSessionPayloadSchema,
  KB_ACCESS_COOKIE_NAME,
  KB_COOKIE_MAX_AGE_MS,
  type Role,
  SERVER_ANALYTICS_EVENTS,
  type SessionProfile,
  VISITOR_ROLE_LABELS,
} from '@repo/shared-schemas'
import { PostHogService } from '../../common/observability/posthog.service.js'
import { escapeTelegramHtml, TelegramNotifierService } from '../../common/observability/telegram-notifier.service.js'
import { appConfig } from '../../config/app.config.js'
import { PrismaService } from '../../prisma/prisma.service.js'
import { TelemetryService } from '../telemetry/telemetry.service.js'

export { type JwtSessionPayload, KB_ACCESS_COOKIE_NAME, KB_COOKIE_MAX_AGE_MS }

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Optional() @Inject(PostHogService) private readonly posthog?: PostHogService,
    @Optional() @Inject(TelegramNotifierService) private readonly telegram?: TelegramNotifierService,
  ) {}

  private isPasscodeMatch(candidate: string, expected: string): boolean {
    const candidateDigest = createHash('sha256').update(candidate).digest()
    const expectedDigest = createHash('sha256').update(expected).digest()
    return timingSafeEqual(candidateDigest, expectedDigest)
  }

  getGuestProfile(): SessionProfile {
    return {
      id: null,
      displayName: null,
      visitorType: null,
      role: 'GUEST',
      expiresAt: null,
    }
  }

  async issueGuestPass(
    input: GuestPassFormInput,
    userAgent?: string | undefined,
  ): Promise<{ profile: SessionProfile; accessToken: string }> {
    const providedPasscode = input.adminPasscode?.trim() ?? ''
    let assignedRole: Role = 'USER'

    if (providedPasscode.length > 0) {
      if (!this.isPasscodeMatch(providedPasscode, appConfig.adminSecretPasscode)) {
        this.logger.warn(
          `[Security] ADMIN_ESCALATION_FAILED: invalid admin passcode attempt (visitorType=${input.visitorType})`,
        )
        this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.adminEscalationFailed, {
          visitorType: input.visitorType,
        })
        void this.telegram?.sendNotification({
          topic: 'alerts',
          dedupKey: `admin-escalation-failed:${input.visitorType}`,
          cooldownMs: 60_000,
          html: [
            '🚨 <b>Security Alert: ADMIN_ESCALATION_FAILED</b>',
            `Visitor type: <code>${escapeTelegramHtml(input.visitorType)}</code>`,
            `Display name: <code>${escapeTelegramHtml(input.displayName)}</code>`,
            'Action: rejected with HTTP 403 (fail-closed).',
          ].join('\n'),
        })
        throw new ForbiddenException('Invalid admin passcode')
      }
      assignedRole = 'ADMIN'
    }

    const expiresAt = new Date(Date.now() + KB_COOKIE_MAX_AGE_MS)
    const session = await this.prisma.createVisitorSession({
      displayName: input.displayName,
      visitorType: input.visitorType,
      role: assignedRole,
      userAgent,
      expiresAt,
    })

    const payload: JwtSessionPayload = {
      sub: session.id,
      displayName: session.displayName,
      visitorType: session.visitorType,
      role: session.role,
      expiresAt: session.expiresAt.toISOString(),
    }

    const accessToken = await this.jwtService.signAsync(payload, {
      algorithm: 'HS256',
      expiresIn: '1d',
    })

    await this.telemetry.publishEvent({
      type: 'GUEST_PASS_ISSUED',
      message: `Guest Pass activated (${VISITOR_ROLE_LABELS[session.visitorType]})`,
      actorRole: session.visitorType,
    })

    // Share the exact session.id with browser posthog.identify(profile.id) to stitch server & client timelines
    this.posthog?.captureForUser(session.id, SERVER_ANALYTICS_EVENTS.guestPassIssued, {
      visitorType: session.visitorType,
      role: session.role,
    })
    if (session.role === 'ADMIN') {
      this.posthog?.captureForUser(session.id, SERVER_ANALYTICS_EVENTS.adminEscalationSucceeded, {
        visitorType: session.visitorType,
      })
      void this.telegram?.sendNotification({
        topic: 'alerts',
        html: [
          '🛡️ <b>Admin Session Activated</b>',
          `Actor: <b>${escapeTelegramHtml(session.displayName)}</b>`,
          `Role badge: <code>${escapeTelegramHtml(VISITOR_ROLE_LABELS[session.visitorType])}</code>`,
        ].join('\n'),
      })
    } else {
      void this.telegram?.sendNotification({
        topic: 'visitors',
        html: [
          '👋 <b>New Guest Pass Issued</b>',
          `Visitor: <b>${escapeTelegramHtml(session.displayName)}</b>`,
          `Profile: <code>${escapeTelegramHtml(VISITOR_ROLE_LABELS[session.visitorType])}</code>`,
        ].join('\n'),
      })
    }

    return {
      profile: {
        id: session.id,
        displayName: session.displayName,
        visitorType: session.visitorType,
        role: session.role,
        expiresAt: session.expiresAt.toISOString(),
      },
      accessToken,
    }
  }

  async resolveSessionFromToken(token?: string | undefined): Promise<SessionProfile> {
    if (!token) {
      return this.getGuestProfile()
    }

    try {
      const verified: unknown = await this.jwtService.verifyAsync(token, {
        algorithms: ['HS256'],
      })
      const parsed = JwtSessionPayloadSchema.safeParse(verified)
      if (!parsed.success) {
        return this.getGuestProfile()
      }
      return {
        id: parsed.data.sub,
        displayName: parsed.data.displayName,
        visitorType: parsed.data.visitorType,
        role: parsed.data.role,
        expiresAt: parsed.data.expiresAt,
      }
    } catch {
      return this.getGuestProfile()
    }
  }
}
