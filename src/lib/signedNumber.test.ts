import { describe, expect, it } from 'vitest'
import { formToDraft, discToForm } from '../domain/discForm'
import { draft } from '../domain/defaults'
import { cleanTyped, composeSigned, splitSigned } from './signedNumber'

describe('splitSigned', () => {
  it('reads stored values', () => {
    expect(splitSigned('-1.5', true)).toEqual({ negative: true, magnitude: '1.5' })
    expect(splitSigned('2', false)).toEqual({ negative: false, magnitude: '2' })
    expect(splitSigned('1', true)).toEqual({ negative: false, magnitude: '1' }) // a real positive turn
    expect(splitSigned('+0.5', true)).toEqual({ negative: false, magnitude: '0.5' })
  })

  it('blank takes the default sign, and zero shows the default sign too', () => {
    expect(splitSigned('', true)).toEqual({ negative: true, magnitude: '' })
    expect(splitSigned('  ', false)).toEqual({ negative: false, magnitude: '' })
    expect(splitSigned('0', true)).toEqual({ negative: true, magnitude: '0' })
    expect(splitSigned('0.0', false)).toEqual({ negative: false, magnitude: '0.0' })
  })

  it('understands the other minus characters', () => {
    expect(splitSigned('−1.5', false).negative).toBe(true)
    expect(splitSigned('–2', false).negative).toBe(true)
  })
})

describe('composeSigned', () => {
  it('adds a minus for negative, never for zero or blank', () => {
    expect(composeSigned('1.5', true)).toBe('-1.5')
    expect(composeSigned('1.5', false)).toBe('1.5')
    expect(composeSigned('0', true)).toBe('0')
    expect(composeSigned('0.', true)).toBe('0.') // mid-typing "0.5"
    expect(composeSigned('0.5', true)).toBe('-0.5')
    expect(composeSigned('', true)).toBe('')
    expect(composeSigned(' 3 ', true)).toBe('-3')
  })

  it('typing 0.5 digit by digit with minus on ends at -0.5', () => {
    let typed = ''
    for (const ch of '0.5') {
      typed += ch
      expect(splitSigned(composeSigned(typed, true), true).magnitude).toBe(typed)
    }
    expect(composeSigned(typed, true)).toBe('-0.5')
  })
})

describe('cleanTyped', () => {
  it('keeps digits, dot and comma, and notices a typed sign', () => {
    expect(cleanTyped('1.5')).toEqual({ magnitude: '1.5', sign: null })
    expect(cleanTyped('-1.5')).toEqual({ magnitude: '1.5', sign: 'minus' })
    expect(cleanTyped('+2')).toEqual({ magnitude: '2', sign: 'plus' })
    expect(cleanTyped('1,5')).toEqual({ magnitude: '1,5', sign: null })
    expect(cleanTyped('a1b')).toEqual({ magnitude: '1', sign: null })
    expect(cleanTyped('-')).toEqual({ magnitude: '', sign: 'minus' })
  })
})

describe('the form accepts what the button produces', () => {
  it('turn typed as 1.5 with the default minus saves as -1.5', () => {
    const base = draft('discs')
    const v = { ...discToForm(base), turn: composeSigned('1.5', true), fade: composeSigned('2', false), speed: '12', glide: '5' }
    const { draft: d, errors } = formToDraft(v, base)
    expect(errors).toEqual({})
    expect([d.speed, d.glide, d.turn, d.fade]).toEqual([12, 5, -1.5, 2])
  })

  it('a positive turn and a negative fade are still possible', () => {
    const base = draft('discs')
    const v = { ...discToForm(base), turn: composeSigned('1', false), fade: composeSigned('1', true) }
    const { draft: d } = formToDraft(v, base)
    expect([d.turn, d.fade]).toEqual([1, -1])
  })

  it('values stored today come back with the right button state', () => {
    const d = draft('discs', { turn: -2, fade: 3 })
    const f = discToForm(d)
    expect(splitSigned(f.turn, true)).toEqual({ negative: true, magnitude: '2' })
    expect(splitSigned(f.fade, false)).toEqual({ negative: false, magnitude: '3' })
  })
})
