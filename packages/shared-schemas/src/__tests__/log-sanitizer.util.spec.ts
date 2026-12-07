import { describe, expect, it } from 'vitest'
import { sanitizeLogValue } from '../log-sanitizer.util.js'

describe('sanitizeLogValue', () => {
  it('strips ANSI escape sequences and trims whitespace', () => {
    const ansi = `${String.fromCharCode(0x1b)}[31mALERT${String.fromCharCode(0x1b)}[0m`
    expect(sanitizeLogValue(`  ${ansi} occurred  `)).toBe('ALERT occurred')
  })

  it('replaces CR/LF and ASCII control characters including NUL and DEL with spaces', () => {
    const raw = `line1\r\nline2\tcol${String.fromCharCode(0x00)}end${String.fromCharCode(0x7f)}!`
    expect(sanitizeLogValue(raw)).toBe('line1  line2 col end !')
  })

  it('truncates strings exceeding maxLength with an ellipsis', () => {
    expect(sanitizeLogValue('abcdefghij', 5)).toBe('abcde…')
    expect(sanitizeLogValue('abcde', 5)).toBe('abcde')
  })
})
