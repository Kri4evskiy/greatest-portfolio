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

export function redactTelegramBotToken(message: string, knownToken?: string | undefined): string {
  let sanitized = message.replace(/bot\d+:[A-Za-z0-9_-]+/gi, 'bot[REDACTED]')
  if (knownToken && knownToken.trim().length > 0) {
    sanitized = sanitized.split(knownToken).join('[REDACTED]')
  }
  return sanitized
}

function closingTagsForStack(openTags: readonly string[]): string {
  let closing = ''
  for (let i = openTags.length - 1; i >= 0; i -= 1) {
    closing += `</${openTags[i]}>`
  }
  return closing
}

/**
 * Truncates Telegram HTML safely within `maxLength`, avoiding broken tags/entities
 * and closing any unclosed formatting tags in LIFO order before appending `…`.
 */
export function truncateTelegramHtmlSafe(html: string, maxLength = MAX_TELEGRAM_MESSAGE_LENGTH): string {
  if (html.length <= maxLength) {
    return html
  }
  if (maxLength <= 1) {
    return '…'.slice(0, Math.max(0, maxLength))
  }

  const tokenPattern = /<\/?([a-zA-Z0-9-]+)(?:\s+[^>]*)?\/?>|&[a-zA-Z0-9#]+;|[\s\S]/g
  const openTags: string[] = []
  let output = ''

  for (const match of html.matchAll(tokenPattern)) {
    const raw = match[0]
    const tagName = match[1]

    if (tagName) {
      const normalizedTag = tagName.toLowerCase()
      const isSelfClosing = raw.endsWith('/>') || normalizedTag === 'br'
      const isClosing = raw.startsWith('</')

      if (isSelfClosing) {
        const closingLen = closingTagsForStack(openTags).length
        if (output.length + raw.length + 1 + closingLen > maxLength) {
          break
        }
        output += raw
        continue
      }

      if (isClosing) {
        const nextOpenTags = [...openTags]
        const idx = nextOpenTags.lastIndexOf(normalizedTag)
        if (idx !== -1) {
          nextOpenTags.splice(idx, 1)
        }
        const closingLen = closingTagsForStack(nextOpenTags).length
        if (output.length + raw.length + 1 + closingLen > maxLength) {
          break
        }
        if (idx !== -1) {
          openTags.splice(idx, 1)
        }
        output += raw
        continue
      }

      const nextOpenTags = [...openTags, normalizedTag]
      const closingLen = closingTagsForStack(nextOpenTags).length
      if (output.length + raw.length + 1 + closingLen > maxLength) {
        break
      }
      openTags.push(normalizedTag)
      output += raw
      continue
    }

    const closingLen = closingTagsForStack(openTags).length
    if (output.length + raw.length + 1 + closingLen > maxLength) {
      break
    }
    output += raw
  }

  return `${output}…${closingTagsForStack(openTags)}`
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

  private isSuppressedByCooldown(dedupKey: string): boolean {
    const now = (this.config.nowMs ?? Date.now)()
    const expiresAt = this.cooldownByKey.get(dedupKey)
    return expiresAt !== undefined && expiresAt > now
  }

  private recordCooldown(dedupKey: string, cooldownMs: number): void {
    const now = (this.config.nowMs ?? Date.now)()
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
  }

  async sendNotification(input: TelegramNotificationInput): Promise<boolean> {
    if (!this.config.botToken || !this.config.adminChatId) {
      return false
    }

    const cooldownMs = input.cooldownMs ?? DEFAULT_COOLDOWN_MS
    if (input.dedupKey && cooldownMs > 0 && this.isSuppressedByCooldown(input.dedupKey)) {
      return false
    }

    const threadId = this.config.threads[input.topic]
    const safeHtml = truncateTelegramHtmlSafe(input.html, MAX_TELEGRAM_MESSAGE_LENGTH)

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

      if (input.dedupKey && cooldownMs > 0) {
        this.recordCooldown(input.dedupKey, cooldownMs)
      }

      return true
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : 'Unknown error'
      const safeMessage = redactTelegramBotToken(rawMessage, this.config.botToken)
      this.logger.warn(`Telegram notification skipped (${input.topic}): ${safeMessage}`)
      return false
    }
  }
}
