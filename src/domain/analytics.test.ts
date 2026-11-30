import { describe, expect, it } from 'vitest'
import { collectionStats } from './analytics'
import { buildLedger } from './money/ledger'
import { build, mkDisc } from './money/testkit'

const discs = [
  mkDisc('d1', { mold: 'Destroyer', manufacturer: 'Innova', plastic: 'Star', type: 'distance', intent: 'keeper', acquired_on: '2025-01-10', estimated_value_cents: 2000, is_special: true, condition: 'new' }),
  mkDisc('d2', { mold: 'Destroyer', manufacturer: 'Innova', plastic: 'Star', type: 'distance', intent: 'flip', acquired_on: '2025-01-20', condition: 'good' }),
  mkDisc('d3', { mold: 'Buzzz', manufacturer: 'Discraft', plastic: 'ESP', type: 'midrange', intent: 'keeper', acquired_on: '2025-03-02', estimated_value_cents: 1500 }),
  mkDisc('d4', { mold: 'Zone', manufacturer: 'Discraft', plastic: 'ESP', type: 'putter', intent: 'flip' }), // no date
  mkDisc('d5', { mold: 'Teebird3', manufacturer: 'Innova', type: null, intent: 'flip', acquired_on: '2025-03-15' }), // no type -> other
  mkDisc('d6', { mold: 'Hex', manufacturer: 'MVP', type: 'midrange', status: 'sold', acquired_on: '2025-02-01' }), // sold: not in the hut
  mkDisc('d7', { is_draft: true }), // draft from photos
  { ...mkDisc('d8', { mold: 'Destroyer', manufacturer: 'innova ', type: 'distance' }), deleted_at: '2025-01-01T00:00:00Z' }, // deleted
]

const { transactions, lines } = build([
  { type: 'buy', date: '2025-01-10', amount: 1800, shipPaid: 200, in: { d1: 1800 } }, // Destroyer 2000
  { type: 'buy', date: '2025-01-20', amount: 1500, in: { d2: 1500 } }, // Destroyer 1500
  { type: 'buy', date: '2025-02-01', amount: 1000, in: { d6: 1000 } },
  { id: 'S', type: 'sell', date: '2025-02-10', amount: 2000, out: { d6: 2000 } },
  { type: 'buy', date: '2025-03-02', amount: 1199, in: { d3: 1199 } },
])
const ledger = buildLedger({ transactions, lines, discs })
const s = collectionStats(discs, ledger)

describe('collectionStats', () => {
  it('counts what is in the hut, not drafts, sold, or deleted discs', () => {
    expect(s).toMatchObject({ total: 5, keepers: 2, flips: 3, special: 1, drafts: 1, estimatedValue: 3500, estimatedCount: 2 })
  })

  it('breaks down by type in a fixed order, untyped as other', () => {
    expect(s.byType.map((c) => [c.label, c.count])).toEqual([
      ['Distance drivers', 2],
      ['Midranges', 1],
      ['Putters', 1],
      ['Other', 1],
    ])
    expect(s.mostCommonType?.label).toBe('Distance drivers')
  })

  it('brand, mold and plastic tallies are case and space insensitive', () => {
    expect(s.byManufacturer.map((c) => [c.label, c.count])).toEqual([
      ['Innova', 3],
      ['Discraft', 2],
    ])
    expect(s.mostCollected?.label).toBe('Innova')
    expect(s.byMold[0]).toMatchObject({ label: 'Destroyer', count: 2 })
    expect(s.byPlastic.map((c) => c.label)).toEqual(['Discraft ESP', 'Innova Star'])
  })

  it('growth runs by month acquired, undated discs counted up front', () => {
    expect(s.undated).toBe(1)
    expect(s.growth).toEqual([
      { key: '2025-01', added: 2, total: 3 },
      { key: '2025-03', added: 2, total: 5 },
    ])
  })

  it('average cost by mold comes from recorded purchases, rounded to the cent', () => {
    expect(s.avgCostByMold).toEqual([
      { key: 'innova|destroyer', label: 'Destroyer', purchases: 2, avgCost: 1750 },
      { key: 'discraft|buzzz', label: 'Buzzz', purchases: 1, avgCost: 1199 },
      { key: 'mvp|hex', label: 'Hex', purchases: 1, avgCost: 1000 },
    ])
  })

  it('most bought and most sold molds, returns cancel sales', () => {
    expect(s.mostBought[0]).toMatchObject({ label: 'Destroyer', count: 2 })
    expect(s.mostSold).toEqual([{ key: 'mvp|hex', label: 'Hex', count: 1 }])
    const back = build([...[], { type: 'refund', date: '2025-02-12', reverses: 'S', amount: 2000, in: { d6: 2000 } }])
    const l2 = buildLedger({ transactions: [...transactions, ...back.transactions], lines: [...lines, ...back.lines], discs })
    expect(collectionStats(discs, l2).mostSold).toEqual([])
  })

  it('an empty collection is fine', () => {
    const e = collectionStats([], buildLedger({ transactions: [], lines: [], discs: [] }))
    expect(e).toMatchObject({ total: 0, mostCollected: null, mostCommonType: null, growth: [], avgCostByMold: [] })
  })
})
