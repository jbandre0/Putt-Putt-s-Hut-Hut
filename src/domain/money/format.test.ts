import { describe, expect, it } from 'vitest'
import { centsToInput, formatCents, formatCentsShort, parseDollars } from './format'

describe('parseDollars', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['$12.05', 1205],
    [' 7 ', 700],
    ['1,234.56', 123456],
    ['.99', 99],
    ['0', 0],
    ['19.99', 1999], // a float-math trap: 19.99 * 100 = 1998.9999...
    ['0.29', 29],
  ])('%s -> %i cents', (input, cents) => {
    expect(parseDollars(input)).toBe(cents)
  })

  it('returns null for blank (a lone $ counts as blank)', () => {
    expect(parseDollars('   ')).toBeNull()
    expect(parseDollars('$')).toBeNull()
  })

  it.each(['-5', 'abc', '1.234', '1.2.3', '.'])('rejects %s', (input) => {
    expect(parseDollars(input)).toBeNaN()
  })
})

describe('formatting', () => {
  it('formats cents', () => {
    expect(formatCents(1250)).toBe('$12.50')
    expect(formatCents(0)).toBe('$0.00')
    expect(formatCents(-305)).toBe('-$3.05')
    expect(formatCentsShort(1200)).toBe('$12')
    expect(formatCentsShort(1250)).toBe('$12.50')
  })

  it('round-trips through the input format', () => {
    for (const c of [0, 5, 99, 100, 1250, 1999, 123456]) {
      expect(parseDollars(centsToInput(c))).toBe(c)
    }
    expect(centsToInput(null)).toBe('')
    expect(centsToInput(-25)).toBe('-0.25')
    expect(centsToInput(-4925)).toBe('-49.25')
  })
})
