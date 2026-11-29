import { describe, expect, it } from 'vitest'
import { businessKpis, byMonth, inventoryKpis, presetRange, sellThrough, staleListings } from './kpis'
import { buildLedger } from './ledger'
import { build, mkDisc } from './testkit'
import { validateTransaction } from './validate'

const ALL = { from: null, to: null }

function run(specs: Parameters<typeof build>[0], discs = ['a', 'b', 'c', 'd', 'e'].map((id) => mkDisc(id, { intent: 'flip' }))) {
  const { transactions, lines } = build(specs)
  const ledger = buildLedger({ transactions, lines, discs })
  return { ledger, k: businessKpis(ledger.entries, ALL), discs }
}

describe('cost basis', () => {
  it('single buy: price + shipping + tax + fees + other', () => {
    const { ledger } = run([{ type: 'buy', date: '2026-01-05', amount: 1500, shipPaid: 450, tax: 120, fees: 30, other: 25, in: { a: 1500 } }])
    expect(ledger.discs.get('a')!.basis).toBe(2125)
  })

  it('lot of 3, equal split, extras follow the price shares, no lost cents', () => {
    // $20.00 for 3 discs + $5.00 shipping + $1.50 tax
    const { ledger } = run([{ type: 'buy', date: '2026-01-05', amount: 2000, shipPaid: 500, tax: 150, in: { a: 667, b: 667, c: 666 } }])
    const b = ['a', 'b', 'c'].map((id) => ledger.discs.get(id)!.basis!)
    // extras 650 split by 667:667:666 -> 216.8, 216.8, 216.4 -> 217, 217, 216
    expect(b).toEqual([884, 884, 882])
    expect(b.reduce((x, y) => x + y, 0)).toBe(2650)
  })

  it('lot with a custom split (one disc worth more)', () => {
    // $30 lot: a rare disc valued at $20, two at $5. $6 shipping.
    const { ledger } = run([{ type: 'buy', date: '2026-01-05', amount: 3000, shipPaid: 600, in: { a: 2000, b: 500, c: 500 } }])
    expect(['a', 'b', 'c'].map((id) => ledger.discs.get(id)!.basis)).toEqual([2400, 600, 600])
  })

  it('a free disc with shipping paid splits shipping equally', () => {
    const { ledger } = run([{ type: 'buy', date: '2026-01-05', amount: 0, shipPaid: 500, in: { a: 0, b: 0 } }])
    expect([ledger.discs.get('a')!.basis, ledger.discs.get('b')!.basis]).toEqual([250, 250])
  })
})

describe('sales', () => {
  it('net proceeds, profit, margin, ROI on a single sale', () => {
    // Bought $15 + $4.50 ship. Sold $32 + $5 shipping collected, fees $4.48, label $5.10.
    const { ledger, k } = run([
      { type: 'buy', date: '2026-01-05', amount: 1500, shipPaid: 450, in: { a: 1500 } },
      { type: 'sell', date: '2026-02-10', amount: 3200, shipCollected: 500, fees: 448, shipPaid: 510, platform: 'ebay', out: { a: 3200 } },
    ])
    const e = ledger.entries[0]!
    expect(e).toMatchObject({ revenue: 3200, netProceeds: 2742, costBasis: 1950, profit: 792, daysHeld: 36, saleCount: 1 })
    expect(k).toMatchObject({ discsSold: 1, revenue: 3200, fees: 448, shippingNet: -10, cogs: 1950, realizedProfit: 792 })
    expect(k.margin).toBeCloseTo(792 / 3200, 10)
    expect(k.roi).toBeCloseTo(792 / 1950, 10)
    expect(ledger.discs.get('a')!.held).toBe('no')
  })

  it('a multi-disc sale splits fees and shipping by price, totals exact', () => {
    const { ledger, k } = run([
      { type: 'buy', date: '2026-01-05', amount: 3000, in: { a: 1000, b: 1000, c: 1000 } },
      { type: 'sell', date: '2026-01-20', amount: 1000, fees: 133, shipPaid: 100, shipCollected: 0, out: { a: 500, b: 300, c: 200 } },
    ])
    // exact 66.5, 39.9, 26.6 -> floors 66, 39, 26 (131), the 2 leftover cents go to the biggest fractions (.9, .6)
    expect(ledger.entries.map((e) => e.fees)).toEqual([66, 40, 27])
    expect(ledger.entries.map((e) => e.shippingPaid)).toEqual([50, 30, 20])
    expect(k.fees).toBe(133)
    expect(k.netProceeds).toBe(1000 - 133 - 100)
    expect(k.realizedProfit).toBe(767 - 3000)
  })

  it('a sale with no recorded purchase has unknown cost and is kept out of profit', () => {
    const { ledger, k } = run([{ type: 'sell', date: '2026-03-01', amount: 2500, fees: 300, out: { d: 2500 } }])
    expect(ledger.entries[0]).toMatchObject({ costBasis: null, profit: null })
    expect(k).toMatchObject({ discsSold: 1, revenue: 2500, realizedProfit: 0, cogs: 0, unknownCostSales: 1, unknownCostNetProceeds: 2200 })
    expect(k.margin).toBeNull()
    expect(ledger.warnings).toEqual([])
  })

  it('selling a disc twice without buying it back warns and treats the second as unknown cost', () => {
    const { ledger } = run([
      { type: 'buy', date: '2026-01-01', amount: 1000, in: { a: 1000 } },
      { type: 'sell', date: '2026-01-02', amount: 2000, out: { a: 2000 } },
      { type: 'sell', date: '2026-01-03', amount: 2000, out: { a: 2000 } },
    ])
    expect(ledger.entries.map((e) => e.profit)).toEqual([1000, null])
    expect(ledger.warnings.map((w) => w.code)).toEqual(['sold_not_held'])
  })

  it('a disc bought back after selling gets its new cost', () => {
    const { ledger } = run([
      { type: 'buy', date: '2026-01-01', amount: 1000, in: { a: 1000 } },
      { type: 'sell', date: '2026-01-02', amount: 2000, out: { a: 2000 } },
      { type: 'buy', date: '2026-02-01', amount: 1500, in: { a: 1500 } },
      { type: 'sell', date: '2026-02-10', amount: 1800, out: { a: 1800 } },
    ])
    expect(ledger.entries.map((e) => e.profit)).toEqual([1000, 300])
  })
})

describe('keepers', () => {
  it('a sold keeper counts as realized, flagged personal, and stays out of avg days to sell', () => {
    const discs = [mkDisc('a', { intent: 'keeper' }), mkDisc('b', { intent: 'flip' })]
    const { k, ledger } = run(
      [
        { type: 'buy', date: '2024-01-01', amount: 2000, in: { a: 2000 } },
        { type: 'buy', date: '2026-01-01', amount: 1000, in: { b: 1000 } },
        { type: 'sell', date: '2026-01-11', amount: 3000, out: { a: 3000 } },
        { type: 'sell', date: '2026-01-21', amount: 1500, out: { b: 1500 } },
      ],
      discs,
    )
    expect(ledger.entries[0]!.fromPersonalCollection).toBe(true)
    expect(k).toMatchObject({ discsSold: 2, realizedProfit: 1500, personalCollectionSales: 1, avgDaysToSell: 20 })
  })

  it('unsold keepers are not inventory; unsold flips are, at cost', () => {
    const discs = [
      mkDisc('a', { intent: 'keeper' }),
      mkDisc('b', { intent: 'flip', status: 'listed', estimated_value_cents: 2500 }),
      mkDisc('c', { intent: 'flip' }), // no purchase recorded
      mkDisc('d', { intent: 'flip', status: 'sold' }),
    ]
    const { transactions, lines } = build([
      { type: 'buy', date: '2026-01-01', amount: 3000, in: { a: 1000, b: 1000, d: 1000 } },
      { type: 'sell', date: '2026-01-05', amount: 1200, out: { d: 1200 } },
    ])
    const ledger = buildLedger({ transactions, lines, discs })
    expect(inventoryKpis(discs, ledger)).toEqual({
      flipCount: 2, inventoryAtCost: 1000, flipsWithUnknownCost: 1, estimatedValue: 2500, estimatedCount: 1, listedCount: 1,
    })
  })
})

describe('trades', () => {
  it('outgoing disc is sold at fair value, incoming disc costs its fair value', () => {
    const { ledger, k } = run([
      { type: 'buy', date: '2026-01-01', amount: 1200, in: { a: 1200 } },
      // Trade a (fair $20) for b (fair $25, he added value). Shipping to send: $4.
      { type: 'trade', date: '2026-01-10', shipPaid: 400, out: { a: 2000 }, in: { b: 2500 } },
      { type: 'sell', date: '2026-02-01', amount: 3000, fees: 390, out: { b: 3000 } },
    ])
    expect(ledger.entries.map((e) => [e.kind, e.netProceeds, e.costBasis, e.profit])).toEqual([
      ['trade_out', 1600, 1200, 400],
      ['sale', 2610, 2500, 110],
    ])
    expect(k).toMatchObject({ discsSold: 2, tradeSales: 1, realizedProfit: 510 })
  })
})

describe('refunds', () => {
  const buyAndSell = [
    { type: 'buy' as const, date: '2026-01-01', amount: 1500, shipPaid: 500, in: { a: 1500 } }, // basis 2000
    { id: 'S', type: 'sell' as const, date: '2026-01-20', amount: 2000, shipCollected: 500, fees: 300, shipPaid: 500, out: { a: 2000 } }, // net 1700, profit -300
  ]

  it('full return: sale reversed in the month it happens, disc back in stock at its old cost', () => {
    // Buyer returns it. Refund $25 (price + shipping). Platform credits $2 of fees. Return label $6.
    const { ledger, k } = run([
      ...buyAndSell,
      { type: 'refund', date: '2026-02-03', reverses: 'S', amount: 2500, feesRefunded: 200, shipPaid: 600, in: { a: 2500 } },
    ])
    const r = ledger.entries[1]!
    expect(r).toMatchObject({ kind: 'refund_return', saleCount: -1, revenue: -2000, fees: -200, shippingPaid: 600, refundAdjustment: 500, costBasis: -2000 })
    // Cash: +25 -3 -5 -25 +2 -6 = -12 on the sale and return; disc ($20 cost) is back.
    expect(r.netProceeds).toBe(-2500 + 200 - 600)
    expect(k).toMatchObject({ discsSold: 0, revenue: 0, cogs: 0, fees: 100, realizedProfit: -1200, netProceeds: 1700 - 2900 })
    expect(ledger.discs.get('a')).toMatchObject({ held: 'yes', basis: 2000, acquiredOn: '2026-01-01' })
    // January still shows the sale; February shows the reversal.
    expect(byMonth(ledger.entries, ALL).map((g) => [g.key, g.discsSold, g.profit])).toEqual([
      ['2026-01', 1, -300],
      ['2026-02', -1, -900],
    ])
  })

  it('after a return the disc can be sold again against the same cost', () => {
    const { ledger, k } = run([
      ...buyAndSell,
      { type: 'refund', date: '2026-02-03', reverses: 'S', amount: 2000, in: { a: 2000 } },
      { type: 'sell', date: '2026-02-20', amount: 2600, out: { a: 2600 } },
    ])
    expect(ledger.entries.at(-1)).toMatchObject({ costBasis: 2000, profit: 600 })
    // Cash: buy -20.00, first sale +17.00, refund -20.00, resale +26.00 = +3.00.
    // The first sale's $3 fee and the $5 label were never refunded, so they stay lost.
    // Entries: -300 (first sale), 0 (return: price back out, cost back in), +600 (resale).
    expect(k.realizedProfit).toBe(300)
    expect(k.discsSold).toBe(1)
  })

  it('partial refund (buyer keeps the disc) is a cost against that sale', () => {
    const { ledger, k } = run([...buyAndSell, { type: 'refund', date: '2026-01-25', reverses: 'S', amount: 400 }])
    expect(ledger.entries[1]).toMatchObject({ kind: 'refund_partial', saleCount: 0, netProceeds: -400, profit: -400 })
    expect(k).toMatchObject({ discsSold: 1, realizedProfit: -700 })
    expect(ledger.discs.get('a')!.held).toBe('no')
  })

  it('a multi-disc sale with one disc returned only reverses that disc', () => {
    const { ledger, k } = run([
      { type: 'buy', date: '2026-01-01', amount: 2000, in: { a: 1000, b: 1000 } },
      { id: 'S2', type: 'sell', date: '2026-01-10', amount: 3000, fees: 300, out: { a: 1800, b: 1200 } },
      { type: 'refund', date: '2026-01-15', reverses: 'S2', amount: 1200, in: { b: 1200 } },
    ])
    expect(ledger.discs.get('b')).toMatchObject({ held: 'yes', basis: 1000 })
    expect(ledger.discs.get('a')!.held).toBe('no')
    // a: 1800-180-1000 = 620. b: 1200-120-1000 = 80, reversed: -1200 +1000 = -200 -> b total -120 (lost its fee share)
    expect(k.realizedProfit).toBe(620 + 80 - 200)
    expect(k.discsSold).toBe(1)
  })

  it('returning a purchase sends the disc back and books any loss', () => {
    const { ledger, k } = run([
      { id: 'B', type: 'buy', date: '2026-01-01', amount: 2000, shipPaid: 500, in: { a: 2000 } },
      { type: 'refund', date: '2026-01-08', reverses: 'B', amount: 2000, shipPaid: 450, out: { a: 2000 } },
    ])
    expect(ledger.entries[0]).toMatchObject({ kind: 'purchase_return', netProceeds: 1550, costBasis: 2500, profit: -950, saleCount: 0 })
    expect(k.discsSold).toBe(0)
    expect(ledger.discs.get('a')!.held).toBe('no')
  })

  it('an old sale cannot be returned once the disc was bought back', () => {
    const { ledger } = run([
      ...buyAndSell,
      { type: 'buy', date: '2026-02-01', amount: 900, in: { a: 900 } },
      { type: 'refund', date: '2026-02-05', reverses: 'S', amount: 2000, in: { a: 2000 } },
    ])
    expect(ledger.discs.get('a')).toMatchObject({ held: 'yes', basis: 900 })
    expect(ledger.warnings.map((w) => w.code)).toEqual(['refund_disc_not_in_sale'])
  })

  it('a return of a disc that was not in the sale is ignored with a warning', () => {
    const { ledger } = run([...buyAndSell, { type: 'refund', date: '2026-02-01', reverses: 'S', amount: 100, in: { b: 100 } }])
    expect(ledger.entries).toHaveLength(1)
    expect(ledger.warnings.map((w) => w.code)).toEqual(['refund_disc_not_in_sale'])
  })
})

describe('soft deletes and ordering', () => {
  it('deleted transactions do not count', () => {
    const { k } = run([...[{ type: 'buy' as const, date: '2026-01-01', amount: 1000, in: { a: 1000 } }], { type: 'sell', date: '2026-01-05', amount: 5000, out: { a: 5000 }, deleted: true }])
    expect(k.discsSold).toBe(0)
  })

  it('order of entry does not matter, dates do', () => {
    const { k } = run([
      { type: 'sell', date: '2026-01-05', amount: 3000, out: { a: 3000 } },
      { type: 'buy', date: '2026-01-01', amount: 1000, in: { a: 1000 } },
    ])
    expect(k.realizedProfit).toBe(2000)
  })
})

describe('ranges and helpers', () => {
  it('filters by date range inclusively', () => {
    const { ledger } = run([
      { type: 'buy', date: '2026-01-01', amount: 3000, in: { a: 1000, b: 1000, c: 1000 } },
      { type: 'sell', date: '2026-01-31', amount: 1500, out: { a: 1500 } },
      { type: 'sell', date: '2026-02-01', amount: 1500, out: { b: 1500 } },
    ])
    expect(businessKpis(ledger.entries, { from: '2026-01-01', to: '2026-01-31' }).discsSold).toBe(1)
    expect(businessKpis(ledger.entries, { from: '2026-02-01', to: null }).realizedProfit).toBe(500)
  })

  it('date presets', () => {
    expect(presetRange('month', '2026-12-15')).toEqual({ from: '2026-12-01', to: '2026-12-15' })
    expect(presetRange('ytd', '2026-12-15')).toEqual({ from: '2026-01-01', to: '2026-12-15' })
    expect(presetRange('30d', '2026-03-01')).toEqual({ from: '2026-01-31', to: '2026-03-01' })
    expect(presetRange('all', '2026-03-01')).toEqual({ from: null, to: null })
  })

  it('sell-through and stale listings', () => {
    const { ledger } = run([
      { type: 'buy', date: '2026-01-01', amount: 2000, in: { a: 1000, b: 1000 } },
      { type: 'sell', date: '2026-01-10', amount: 1500, out: { a: 1500 } },
    ])
    expect(sellThrough(ledger.entries, ALL, 3)).toBe(0.25)
    const listed = [mkDisc('x', { status: 'listed', listed_at: '2026-01-01T12:00:00Z' }), mkDisc('y', { status: 'listed', listed_at: '2026-02-01T12:00:00Z' })]
    expect(staleListings(listed, 30, '2026-02-15').map((s) => [s.disc.id, s.daysListed])).toEqual([['x', 44]])
  })
})

describe('validateTransaction', () => {
  const base = { amount_cents: 0, fees_cents: 0, shipping_paid_cents: 0, shipping_collected_cents: 0, tax_cents: 0, other_costs_cents: 0, fees_refunded_cents: 0, reverses_transaction_id: null, occurred_on: '2026-01-01' }

  it('accepts a good lot purchase and catches a split that does not add up', () => {
    const lines = [{ disc_id: 'a', direction: 'in' as const, allocated_cents: 667 }, { disc_id: 'b', direction: 'in' as const, allocated_cents: 667 }]
    expect(validateTransaction({ ...base, type: 'buy', amount_cents: 1334 }, lines)).toEqual([])
    expect(validateTransaction({ ...base, type: 'buy', amount_cents: 2000 }, lines)).toEqual(['Disc shares add up to 1334 cents, but the price is 2000'])
  })

  it('catches fractional cents, negative money, and missing discs', () => {
    const errs = validateTransaction({ ...base, type: 'sell', amount_cents: 10.5, fees_cents: -1 }, [])
    expect(errs).toContain('amount must be zero or more, in whole cents')
    expect(errs).toContain('fees must be zero or more, in whole cents')
    expect(errs).toContain('Add at least one disc to the sale')
  })

  it('trades need both sides and no cash amount', () => {
    expect(validateTransaction({ ...base, type: 'trade', amount_cents: 500 }, [{ disc_id: 'a', direction: 'out', allocated_cents: 1000 }])).toEqual([
      'Add the disc you got',
      'Trades use the fair value on each disc, not an amount. Record any cash as a separate sale or purchase',
    ])
  })

  it('refunds must point at a real original and only return its discs', () => {
    expect(validateTransaction({ ...base, type: 'refund', amount_cents: 100 }, [])).toEqual(['A refund must point to the sale or purchase it reverses'])
    const original = { type: 'sell' as const, lines: [{ disc_id: 'a', direction: 'out' as const, allocated_cents: 2000 }] }
    expect(validateTransaction({ ...base, type: 'refund', amount_cents: 2000, reverses_transaction_id: 'S' }, [{ disc_id: 'a', direction: 'in', allocated_cents: 2000 }], original)).toEqual([])
    expect(validateTransaction({ ...base, type: 'refund', amount_cents: 2000, reverses_transaction_id: 'S' }, [{ disc_id: 'z', direction: 'in', allocated_cents: 2000 }], original)).toEqual([
      'A returned disc was not part of the original transaction',
    ])
  })
})
