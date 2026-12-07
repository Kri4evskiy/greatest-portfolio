import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTelemetryStream } from '../use-telemetry-stream'

class MockEventSource {
  static instances: MockEventSource[] = []
  static readonly CLOSED = 2

  readyState = 1
  onopen: (() => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  close = vi.fn(() => {
    this.readyState = MockEventSource.CLOSED
  })

  constructor(readonly url: string) {
    MockEventSource.instances.push(this)
  }
}

describe('useTelemetryStream (visibilitychange pause & resume)', () => {
  afterEach(() => {
    MockEventSource.instances = []
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    vi.unstubAllGlobals()
  })

  it('closes EventSource when tab becomes hidden and reconnects when visible again', () => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    vi.stubGlobal('EventSource', MockEventSource)

    const { result, unmount } = renderHook(() => useTelemetryStream())
    expect(MockEventSource.instances).toHaveLength(1)

    const firstSource = MockEventSource.instances[0]
    act(() => {
      firstSource?.onopen?.()
    })
    expect(result.current.sseConnected).toBe(true)

    // Tab moves to background -> socket closes immediately and sseConnected flips false
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(firstSource?.close).toHaveBeenCalledTimes(1)
    expect(result.current.sseConnected).toBe(false)

    // Tab returns to foreground -> opens a fresh EventSource connection
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(MockEventSource.instances).toHaveLength(2)

    unmount()
  })
})
