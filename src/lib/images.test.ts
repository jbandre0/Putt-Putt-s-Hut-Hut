import { describe, expect, it } from 'vitest'
import { fitWithin, thumbPath } from './images'

describe('fitWithin', () => {
  it('scales the long edge down to the max', () => {
    expect(fitWithin(4032, 3024, 1200)).toEqual({ w: 1200, h: 900 }) // iPhone landscape
    expect(fitWithin(3024, 4032, 1200)).toEqual({ w: 900, h: 1200 }) // portrait
  })

  it('never upscales small images', () => {
    expect(fitWithin(800, 600, 1200)).toEqual({ w: 800, h: 600 })
  })

  it('keeps at least 1px', () => {
    expect(fitWithin(10000, 1, 100)).toEqual({ w: 100, h: 1 })
  })
})

describe('thumbPath', () => {
  it('adds .thumb before the extension', () => {
    expect(thumbPath('h/d/abc.webp')).toBe('h/d/abc.thumb.webp')
    expect(thumbPath('h/d/abc.jpg')).toBe('h/d/abc.thumb.jpg')
  })
})
