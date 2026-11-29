import { describe, expect, it } from 'vitest'
import { draft } from './defaults'
import { discToForm, formToDraft, learnFromCollection, parseTags } from './discForm'
import type { Disc } from './types'

const base = draft('discs')

describe('disc form', () => {
  it('round-trips a full disc', () => {
    const d = draft('discs', {
      manufacturer: 'Innova', mold: 'Destroyer', plastic: 'Star', weight_g: 175, color: 'Red', color_hex: '#d94040',
      type: 'distance', speed: 12, glide: 5, turn: -1, fade: 3, personal_turn: -2.5, condition: 'good',
      intent: 'flip', tags: ['glow', 'first run'], is_special: true, special_notes: 'Tour series',
      estimated_value_cents: 4500, acquired_on: '2025-06-01', acquired_new: false, acquired_source_type: 'tournament',
    })
    const { draft: out, errors } = formToDraft(discToForm(d), d)
    expect(errors).toEqual({})
    expect(out).toEqual({ ...d, is_draft: false })
  })

  it('turns blanks into nulls and trims text', () => {
    const v = { ...discToForm(base), mold: '  Buzzz ', plastic: '   ', speed: '' }
    const { draft: out } = formToDraft(v, base)
    expect(out.mold).toBe('Buzzz')
    expect(out.plastic).toBeNull()
    expect(out.speed).toBeNull()
  })

  it('accepts +, comma decimals, and rounds to one decimal', () => {
    const v = { ...discToForm(base), turn: '-1,5', fade: '+2', glide: '4.25' }
    const { draft: out, errors } = formToDraft(v, base)
    expect(errors).toEqual({})
    expect(out.turn).toBe(-1.5)
    expect(out.fade).toBe(2)
    expect(out.glide).toBe(4.3)
  })

  it('reports errors that match the database checks', () => {
    const v = { ...discToForm(base), weight_g: '250', speed: '16', turn: '3', estimated_value: 'abc', color_hex: 'red' }
    const { errors } = formToDraft(v, base)
    expect(Object.keys(errors).sort()).toEqual(['color_hex', 'estimated_value', 'speed', 'turn', 'weight_g'])
  })

  it('clears special notes when not special', () => {
    const v = { ...discToForm(base), is_special: false, special_notes: 'left over' }
    expect(formToDraft(v, base).draft.special_notes).toBeNull()
  })

  it('parses tags, dropping blanks and duplicates', () => {
    expect(parseTags('glow, Glow, , first run ,')).toEqual(['glow', 'first run'])
  })
})

describe('learnFromCollection', () => {
  const mk = (p: Partial<Disc>, updated: string): Disc =>
    ({ ...draft('discs', p), household_id: 'h', created_at: updated, updated_at: updated, deleted_at: null, version: 1 }) as Disc

  it('copies type and numbers from the newest matching mold', () => {
    const discs = [
      mk({ mold: 'Buzzz', manufacturer: 'Discraft', type: 'midrange', speed: 5, glide: 4, turn: -1, fade: 1 }, '2026-01-01'),
      mk({ mold: 'buzzz', manufacturer: 'Discraft', type: 'midrange', speed: 5, glide: 4, turn: -0.5, fade: 1 }, '2026-02-01'),
    ]
    expect(learnFromCollection('BUZZZ', '', discs)?.turn).toBe(-0.5)
    expect(learnFromCollection('Buzzz', 'Innova', discs)).toBeNull()
    expect(learnFromCollection('', '', discs)).toBeNull()
  })
})
