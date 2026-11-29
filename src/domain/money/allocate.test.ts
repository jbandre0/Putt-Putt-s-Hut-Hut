import { describe, expect, it } from 'vitest'
import { rng } from '../seed/generate'
import { allocate, splitEqually } from './allocate'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('allocate', () => {
  it('splits equally with leftover cents going first-come', () => {
    expect(splitEqually(2000, 3)).toEqual([667, 667, 666])
    expect(splitEqually(100, 3)).toEqual([34, 33, 33])
    expect(splitEqually(1, 3)).toEqual([1, 0, 0])
    expect(splitEqually(0, 3)).toEqual([0, 0, 0])
  })

  it('splits in proportion to weights', () => {
    expect(allocate(1000, [1500, 500])).toEqual([750, 250])
    expect(allocate(500, [2000, 1000, 1000])).toEqual([250, 125, 125])
    // 799 * 1/3 = 266.33, *2/3 = 532.67 -> remainder goes to the bigger fraction
    expect(allocate(799, [1, 2])).toEqual([266, 533])
  })

  it('treats all-zero weights as an equal split', () => {
    expect(allocate(301, [0, 0, 0])).toEqual([101, 100, 100])
  })

  it('gives nothing to zero-weight shares when others have weight', () => {
    expect(allocate(1000, [0, 1, 0])).toEqual([0, 1000, 0])
  })

  it('rejects fractional cents, negatives and splitting money across nothing', () => {
    expect(() => allocate(10.5, [1])).toThrow()
    expect(() => allocate(-1, [1])).toThrow()
    expect(() => allocate(5, [])).toThrow()
    expect(allocate(0, [])).toEqual([])
    expect(() => allocate(5, [1, -1])).toThrow()
  })

  it('never loses or invents a cent (5,000 random cases)', () => {
    const r = rng(99)
    for (let k = 0; k < 5000; k++) {
      const n = 1 + Math.floor(r() * 12)
      const total = Math.floor(r() * 200000)
      const weights = Array.from({ length: n }, () => (r() < 0.15 ? 0 : Math.floor(r() * 10000)))
      const out = allocate(total, weights)
      expect(sum(out)).toBe(total)
      const wsum = sum(weights)
      out.forEach((s, i) => {
        expect(Number.isInteger(s)).toBe(true)
        const exact = wsum === 0 ? total / n : (total * weights[i]!) / wsum
        expect(Math.abs(s - exact)).toBeLessThan(1)
      })
    }
  })
})
