import { describe, expect, it } from 'vitest'
import { draft } from './defaults'
import {
  activeFilterCount,
  applyFilters,
  countByType,
  DEFAULT_FILTERS,
  facets,
  normalizeFilters,
  sortDiscs,
  type DiscFilters,
} from './filters'
import { generateSeed } from './seed/generate'
import type { Disc } from './types'

function disc(p: Partial<Disc>): Disc {
  return {
    ...(draft('discs', p) as Disc),
    household_id: 'h',
    created_at: p.created_at ?? '2026-01-01T00:00:00Z',
    updated_at: p.updated_at ?? '2026-01-01T00:00:00Z',
    deleted_at: null,
    version: 1,
  }
}

const ctx = { baggedIds: new Set<string>() }
const f = (p: Partial<DiscFilters>): DiscFilters => ({ ...DEFAULT_FILTERS, ...p })

const A = disc({ mold: 'Destroyer', manufacturer: 'Innova', plastic: 'Star', type: 'distance', weight_g: 175, color: 'Red', speed: 12, glide: 5, turn: -1, fade: 3, tags: ['glow'] })
const B = disc({ mold: 'Buzzz', manufacturer: 'Discraft', plastic: 'ESP', type: 'midrange', weight_g: 177, color: 'Blue', speed: 5, glide: 4, turn: -1, fade: 1, intent: 'flip' })
const C = disc({ mold: 'Zone', manufacturer: 'discraft', plastic: 'Z', type: 'putter', weight_g: 174, color: 'red', speed: 4, glide: 3, turn: 0, fade: 3, status: 'listed', location_id: 'loc1' })
const D = disc({ mold: 'Aviar', manufacturer: 'Innova', type: 'putter', status: 'sold' })
const E = disc({ mold: null, is_draft: true })
const all = [A, B, C, D, E]

describe('applyFilters', () => {
  it('defaults to discs in the hut (owned or listed)', () => {
    expect(applyFilters(all, DEFAULT_FILTERS, ctx)).toEqual([A, B, C, E])
  })

  it('explicit statuses override the default', () => {
    expect(applyFilters(all, f({ statuses: ['sold'] }), ctx)).toEqual([D])
  })

  it('matches manufacturer and color case-insensitively', () => {
    expect(applyFilters(all, f({ manufacturers: ['Discraft'] }), ctx)).toEqual([B, C])
    expect(applyFilters(all, f({ colors: ['RED'] }), ctx)).toEqual([A, C])
  })

  it('combines type, intent, weight range, location and tags', () => {
    expect(applyFilters(all, f({ types: ['putter', 'midrange'] }), ctx)).toEqual([B, C])
    expect(applyFilters(all, f({ intent: 'flip' }), ctx)).toEqual([B])
    expect(applyFilters(all, f({ weightMin: 175, weightMax: 176 }), ctx)).toEqual([A])
    expect(applyFilters(all, f({ locationIds: ['loc1'] }), ctx)).toEqual([C])
    expect(applyFilters(all, f({ locationIds: ['none'] }), ctx)).toEqual([A, B, E])
    expect(applyFilters(all, f({ tags: ['Glow'] }), ctx)).toEqual([A])
  })

  it('filters by bag membership and drafts', () => {
    const bagged = { baggedIds: new Set([B.id]) }
    expect(applyFilters(all, f({ inBag: 'yes' }), bagged)).toEqual([B])
    expect(applyFilters(all, f({ inBag: 'no' }), bagged)).toEqual([A, C, E])
    expect(applyFilters(all, f({ drafts: true }), ctx)).toEqual([E])
  })

  it('search needs every word to match somewhere', () => {
    expect(applyFilters(all, f({ q: 'discraft z' }), ctx)).toEqual([B, C])
    expect(applyFilters(all, f({ q: 'zone discraft' }), ctx)).toEqual([C])
    expect(applyFilters(all, f({ q: 'nothing-like-this' }), ctx)).toEqual([])
  })

  it('filters 500 discs quickly', () => {
    const seed = generateSeed(500, 3).discs.map((d) => disc(d))
    const t0 = performance.now()
    for (let i = 0; i < 20; i++) applyFilters(seed, f({ q: 'star', types: ['distance'], weightMin: 170 }), ctx)
    expect((performance.now() - t0) / 20).toBeLessThan(10)
  })
})

describe('sortDiscs', () => {
  it('sorts by stability using personal numbers when present', () => {
    const flippy = disc({ mold: 'X', turn: -1, fade: 3, personal_turn: -3, personal_fade: 0 }) // -3
    const neutral = disc({ mold: 'Y', turn: 0, fade: 1 }) // 1
    const beef = disc({ mold: 'Z', turn: 0, fade: 4 }) // 4
    expect(sortDiscs([beef, neutral, flippy], { key: 'stability', dir: 'asc' }).map((d) => d.mold)).toEqual(['X', 'Y', 'Z'])
  })

  it('puts missing values last in both directions', () => {
    const asc = sortDiscs(all, { key: 'weight', dir: 'asc' })
    const desc = sortDiscs(all, { key: 'weight', dir: 'desc' })
    expect(asc.map((d) => d.weight_g).slice(0, 3)).toEqual([174, 175, 177])
    expect(desc.map((d) => d.weight_g).slice(0, 3)).toEqual([177, 175, 174])
    expect(asc.at(-1)!.weight_g).toBeNull()
    expect(desc.at(-1)!.weight_g).toBeNull()
  })
})

describe('helpers', () => {
  it('facets dedupe case-insensitively and sort', () => {
    expect(facets(all).manufacturers).toEqual(['Discraft', 'Innova'])
  })

  it('counts by type, untyped as other', () => {
    expect(countByType([A, B, C, E])).toEqual({ all: 4, putter: 1, midrange: 1, fairway: 0, distance: 1, other: 1 })
  })

  it('counts active filter groups and normalizes old saved views', () => {
    expect(activeFilterCount(f({ intent: 'flip', weightMin: 170, weightMax: 175 }))).toBe(2)
    expect(normalizeFilters({ intent: 'keeper' })).toEqual({ ...DEFAULT_FILTERS, intent: 'keeper' })
  })
})
