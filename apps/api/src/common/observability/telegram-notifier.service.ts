import { Injectable, Logger } from '@nestjs/common'
import { appConfig, type TelegramTopicThreads } from '../../config/app.config.js'

export type TelegramOpsTopic = keyof TelegramTopicThreads

export interface TelegramActionButton {
  text: string
  url: string
}

export interface TelegramNotificationInput {
  topic: TelegramOpsTopic
  html: string
  dedupKey?: string | undefined
  cooldownMs?: number | undefined
  actionButton?: TelegramActionButton | undefined
}

interface TelegramNotifierConfig {
  botToken: string | undefined
  adminChatId: string | undefined
  threads: TelegramTopicThreads
  fetchImpl?: typeof fetch
  nowMs?: () => number
}

const DEFAULT_COOLDOWN_MS = 60_000
const MAX_DEDUP_ENTRIES = 500
const TELEGRAM_REQUEST_TIMEOUT_MS = 5_000
const MAX_TELEGRAM_MESSAGE_LENGTH = 3_900

export function escapeTelegramHtml(raw: string): string {
  return raw.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Zero-dependency Telegram Admin Ops notifier (`fetch` -> Telegram Bot API `sendMessage`).
 * - Works in both dev & production whenever `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ADMIN_CHAT_ID` are set;
 *   operates as a graceful no-op when unconfigured.
 * - Routes messages into optional Forum Topics (`#errors`, `#visitors`, `#alerts`) via `message_thread_id`.
 * - Protects against alert floods via a bounded in-memory cooldown map (max 500 keys).
 * - Never throws into caller flows so Telegram outages can never break API endpoints.
 */
@Injectable()
export class TelegramNotifierService {
  private readonly logger = new Logger(TelegramNotifierService.name)
  private readonly cooldownByKey = new Map<string, number>()
  private config: TelegramNotifierConfig

  constructor() {
    this.config = {
      botToken: appConfig.telegramBotToken,
      adminChatId: appConfig.telegramAdminChatId,
      threads: appConfig.telegramThreads,
    }
  }

  static createForTesting(config: TelegramNotifierConfig): TelegramNotifierService {
    const instance = new TelegramNotifierService()
    instance.config = config
    return instance
  }

  isConfigured(): boolean {
    return Boolean(this.config.botToken && this.config.adminChatId)
  }

  private shouldSuppressByCooldown(dedupKey: string, cooldownMs: number): boolean {
    const now = (this.config.nowMs ?? Date.now)()
    const expiresAt = this.cooldownByKey.get(dedupKey)
    if (expiresAt !== undefined && expiresAt > now) {
      return true
    }

    if (this.cooldownByKey.size >= MAX_DEDUP_ENTRIES) {
      for (const [key, exp] of this.cooldownByKey) {
        if (exp <= now) {
          this.cooldownByKey.delete(key)
        }
      }
      if (this.cooldownByKey.size >= MAX_DEDUP_ENTRIES) {
        const oldestKey = this.cooldownByKey.keys().next().value
        if (oldestKey) {
          this.cooldownByKey.delete(oldestKey)
        }
      }
    }

    this.cooldownByKey.set(dedupKey, now + cooldownMs)
    return false
  }

  async sendNotification(input: TelegramNotificationInput): Promise<boolean> {
    if (!this.config.botToken || !this.config.adminChatId) {
      return false
    }

    if (input.dedupKey) {
      const cooldownMs = input.cooldownMs ?? DEFAULT_COOLDOWN_MS
      if (cooldownMs > 0 && this.shouldSuppressByCooldown(input.dedupKey, cooldownMs)) {
        return false
      }
    }

    const threadId = this.config.threads[input.topic]
    const safeHtml =
      input.html.length > MAX_TELEGRAM_MESSAGE_LENGTH
        ? `${input.html.slice(0, MAX_TELEGRAM_MESSAGE_LENGTH)}…`
        : input.html

    const payload: Record<string, unknown> = {
      chat_id: this.config.adminChatId,
      text: safeHtml,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }

    if (threadId !== undefined) {
      payload.message_thread_id = threadId
    }

    if (input.actionButton && isSafeHttpsUrl(input.actionButton.url)) {
      payload.reply_markup = {
        inline_keyboard: [[{ text: input.actionButton.text, url: input.actionButton.url }]],
      }
    }

    const fetchFn = this.config.fetchImpl ?? fetch
    const endpoint = `https://api.telegram.org/bot${this.config.botToken}/sendMessage`

    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
      })

      if (!response.ok) {
        this.logger.warn(`Telegram Bot API returned HTTP ${response.status} for topic=${input.topic}`)
        return false
      }

      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      this.logger.warn(`Telegram notification skipped (${input.topic}): ${message}`)
      return false
    }
  }
}
