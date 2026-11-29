import { describe, expect, it } from 'vitest'
import { draft } from '../defaults'
import type { Disc } from '../types'
import { bagOrder, coverage, findGaps, findOverlaps, stabilityBand, stabilityOf, toPoints } from './analysis'

let n = 0
function disc(mold: string, type: Disc['type'], f: [number | null, number | null, number | null, number | null], extra: Partial<Disc> = {}): Disc {
  const [speed, glide, turn, fade] = f
  return {
    ...(draft('discs', { mold, type, speed, glide, turn, fade, ...extra }) as Disc),
    id: `d${++n}`,
    household_id: 'h',
    created_at: '',
    updated_at: '',
    deleted_at: null,
    version: 1,
  }
}

const aviar = disc('Aviar', 'putter', [2, 3, 0, 1])
const zone = disc('Zone', 'putter', [4, 3, 0, 3])
const buzzz = disc('Buzzz', 'midrange', [5, 4, -1, 1])
const roc3 = disc('Roc3', 'midrange', [5, 4, 0, 3])
const leopard3 = disc('Leopard3', 'fairway', [7, 5, -2, 1])
const teebird3 = disc('Teebird3', 'fairway', [7, 5, 0, 2])
const firebird = disc('Firebird', 'fairway', [9, 3, 0, 4])
const destroyer = disc('Destroyer', 'distance', [12, 5, -1, 3])
const unknown = disc('Mystery', null, [null, null, null, null])

describe('stability', () => {
  it('is turn plus fade, bands at -1 and 2.5', () => {
    expect(stabilityOf(-1, 3)).toBe(2)
    expect(stabilityOf(null, null)).toBeNull()
    expect(stabilityBand(-1)).toBe('under')
    expect(stabilityBand(-0.5)).toBe('neutral')
    expect(stabilityBand(2)).toBe('neutral')
    expect(stabilityBand(2.5)).toBe('over')
  })

  it('uses his personal numbers when present', () => {
    const beat = disc('Destroyer', 'distance', [12, 5, -1, 3], { personal_turn: -3, personal_fade: 1 })
    const { points } = toPoints([beat])
    expect(points[0]).toMatchObject({ stability: -2, stabilityBand: 'under', personal: true })
  })

  it('keeps discs without numbers off the chart but reports them', () => {
    const r = toPoints([aviar, unknown])
    expect(r.points).toHaveLength(1)
    expect(r.unplotted).toEqual([unknown])
  })

  it('falls back to speed for discs without a type', () => {
    const typeless = disc('Thing', null, [8, 5, -2, 1])
    expect(toPoints([typeless]).points[0]!.speedBand).toBe('fairway')
  })
})

describe('coverage and gaps', () => {
  const bag = [aviar, zone, buzzz, roc3, leopard3, teebird3, firebird, destroyer]

  it('places each disc in its cell', () => {
    const c = coverage(toPoints(bag).points)
    expect(c.get('putter:neutral')!.map((p) => p.disc.mold)).toEqual(['Aviar'])
    expect(c.get('putter:over')!.map((p) => p.disc.mold)).toEqual(['Zone'])
    expect(c.get('fairway:over')!.map((p) => p.disc.mold)).toEqual(['Firebird'])
    expect(c.get('distance:neutral')!.map((p) => p.disc.mold)).toEqual(['Destroyer'])
  })

  it('names empty spots and finds candidates he already owns', () => {
    const wraith = disc('Wraith', 'distance', [11, 5, -1, 3])
    const sidewinder = disc('Sidewinder', 'fairway', [9, 5, -3, 1]) // under, but fairway:under is filled
    const thrasher = disc('Thrasher', 'distance', [12, 5, -3, 2])
    const sold = disc('Shryke', 'distance', [13, 6, -2, 2], { status: 'sold' })
    const gaps = findGaps(bag, [...bag, wraith, sidewinder, thrasher, sold], { roomLeft: 12 })
    const keys = gaps.map((g) => g.cell)
    expect(keys).toContain('distance:under')
    expect(keys).toContain('distance:over')
    expect(keys).toContain('midrange:under')
    expect(keys).not.toContain('fairway:under')
    const under = gaps.find((g) => g.cell === 'distance:under')!
    expect(under.message).toBe('No understable distance yet, easy distance and big turnover shots.')
    expect(under.candidates.map((d) => d.mold)).toEqual(['Thrasher']) // sold Shryke excluded
  })

  it('stays quiet about putter extras when the bag is full', () => {
    const gaps = findGaps([buzzz], [buzzz], { roomLeft: 0 })
    expect(gaps.map((g) => g.cell)).toContain('putter:neutral')
    expect(gaps.map((g) => g.cell)).not.toContain('putter:under')
  })

  it('handles an empty bag and discs with missing numbers', () => {
    expect(findGaps([], [], { roomLeft: 20 })).toHaveLength(12)
    expect(findGaps([unknown], [unknown], { roomLeft: 19 })).toHaveLength(12)
  })
})

describe('overlaps', () => {
  it('groups near-identical discs and treats same-mold as backups', () => {
    const d2 = disc('Destroyer', 'distance', [12, 5, -1, 3], { weight_g: 172 })
    const d1 = { ...destroyer, weight_g: 175 }
    const wraith = disc('Wraith', 'distance', [11, 5, -1, 3])
    const o = findOverlaps([d1, d2, wraith, buzzz, aviar])
    expect(o).toHaveLength(1)
    expect(o[0]!.discs.map((d) => d.mold).sort()).toEqual(['Destroyer', 'Destroyer', 'Wraith'])
    expect(o[0]!.sameMold).toBe(false)
    const same = findOverlaps([d1, d2])
    expect(same[0]!.sameMold).toBe(true)
    expect(same[0]!.message).toMatch(/Backups or different wear levels/)
  })

  it('does not group different shots', () => {
    expect(findOverlaps([buzzz, roc3, teebird3, leopard3])).toEqual([])
  })
})

describe('bagOrder', () => {
  it('puts putters first, then by speed, unknowns last', () => {
    expect(bagOrder([destroyer, unknown, buzzz, aviar, teebird3]).map((d) => d.mold)).toEqual([
      'Aviar', 'Buzzz', 'Teebird3', 'Destroyer', 'Mystery',
    ])
  })
})
