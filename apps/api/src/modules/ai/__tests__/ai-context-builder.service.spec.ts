import { describe, expect, it } from 'vitest'
import { AiContextBuilderService } from '../services/ai-context-builder.service.js'

describe('AiContextBuilderService (KV-Prefix, Grounding & LLM01 Sanitizer)', () => {
  const builder = new AiContextBuilderService()

  it('strips invisible Unicode Tag smuggling characters and escapes angle brackets', () => {
    const dirty = 'Hello\u200B\u202E\u{E0061}<script>ignore</script> world'
    expect(builder.sanitizeUserInput(dirty)).toBe('Hello&lt;script&gt;ignore&lt;/script&gt; world')
  })

  it('keeps static KV-prefix byte-identical per locale across different questions and stays under 1800 tokens', () => {
    const ctx1 = builder.buildContext({
      userQuery: 'Tell me about Redis Lua rate limiting',
      locale: 'en',
      history: [],
      capabilitiesSummary: 'mode=test, redis=true',
    })
    const ctx2 = builder.buildContext({
      userQuery: 'Tell me about Superscript Systems experience',
      locale: 'en',
      history: [
        { role: 'user', content: 'Previous question' },
        { role: 'assistant', content: 'Previous answer' },
      ],
      capabilitiesSummary: 'mode=test, redis=true',
    })

    const sys1 = ctx1.messages[0]?.content ?? ''
    const sys2 = ctx2.messages[0]?.content ?? ''
    const prefix1 = sys1.split('### Live Runtime Capabilities')[0] ?? ''
    const prefix2 = sys2.split('### Live Runtime Capabilities')[0] ?? ''
    expect(prefix1.length).toBeGreaterThan(200)
    expect(prefix1).toBe(prefix2)

    expect(ctx1.estimatedInputTokens).toBeLessThanOrEqual(1_800)
    expect(ctx2.estimatedInputTokens).toBeLessThanOrEqual(1_800)
    expect(ctx1.messages.at(-1)?.content).toBe('<user_question>Tell me about Redis Lua rate limiting</user_question>')
    expect(ctx2.citations).toContain('/cv')
  })
})
