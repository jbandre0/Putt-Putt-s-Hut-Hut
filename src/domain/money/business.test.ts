import { describe, expect, it } from 'vitest'
import { bpsToPercent, percentToBps, rundownLines, statusFixes, suggestedFee, transactionCsvRows, TX_CSV_HEADERS } from './business'
import { FIXTURE_DISCS, FIXTURE_SPECS } from './fixture15'
import { businessKpis } from './kpis'
import { buildLedger } from './ledger'
import { build, mkDisc } from './testkit'

describe('fees', () => {
  it('suggests a fee from a preset on price plus shipping collected, rounded half up', () => {
    expect(suggestedFee({ fee_bps: 1325, fee_fixed_cents: 40 }, 3200, 500)).toBe(Math.floor((3700 * 1325 + 5000) / 10000) + 40) // 490 + 40
    expect(suggestedFee({ fee_bps: 1325, fee_fixed_cents: 40 }, 3200, 500)).toBe(530)
    expect(suggestedFee({ fee_bps: 1000, fee_fixed_cents: 0 }, 5, 0)).toBe(1) // 0.5 rounds up
    expect(suggestedFee({ fee_bps: 1000, fee_fixed_cents: 30 }, 0, 0)).toBe(0)
    expect(suggestedFee(null, 5000)).toBe(0)
  })

  it('converts percents', () => {
    expect(bpsToPercent(1325)).toBe('13.25')
    expect(bpsToPercent(1000)).toBe('10')
    expect(bpsToPercent(0)).toBe('0')
    expect(percentToBps('13.25%')).toBe(1325)
    expect(percentToBps('')).toBe(0)
    expect(percentToBps('120')).toBeNull()
    expect(percentToBps('abc')).toBeNull()
  })
})

describe('the rundown', () => {
  const { transactions, lines } = build(FIXTURE_SPECS)
  const ledger = buildLedger({ transactions, lines, discs: FIXTURE_DISCS })

  it('reads like a sentence', () => {
    const k = businessKpis(ledger.entries, { from: '2026-10-01', to: '2026-10-31' })
    expect(rundownLines(k, 'October', { staleCount: 0, listedCount: 0, inventoryAtCost: 0 })).toEqual(['October: sold 3 discs, profit $17.38.'])
  })

  it('handles losses, unknown costs, listings and stock', () => {
    const k = businessKpis(ledger.entries, { from: '2026-11-01', to: '2026-11-30' })
    expect(rundownLines(k, 'This month', { staleCount: 2, listedCount: 5, inventoryAtCost: 2500 })).toEqual([
      'This month: sold 2 discs, a loss of $8.65.',
      "1 sale has no purchase price recorded, so it isn't in the profit.",
      '5 listed for sale right now, 2 sitting a while.',
      '$25 tied up in discs to flip.',
    ])
  })

  it('says so when nothing sold', () => {
    const k = businessKpis(ledger.entries, { from: '2027-01-01', to: '2027-01-31' })
    expect(rundownLines(k, 'This month', { staleCount: 0, listedCount: 0, inventoryAtCost: 0 })).toEqual(['This month: nothing sold yet.'])
  })
})

describe('statusFixes', () => {
  it('follows the money and leaves hand-set statuses alone', () => {
    const discs = [
      mkDisc('a', { status: 'owned' }), // sold in the ledger -> sold
      mkDisc('b', { status: 'listed' }), // traded away -> traded
      mkDisc('c', { status: 'sold' }), // returned -> owned
      mkDisc('d', { status: 'lost' }), // bought, never sold, marked lost by hand -> leave
      mkDisc('e', { status: 'sold' }), // not touched by money -> leave
    ]
    const { transactions, lines } = build([
      { type: 'buy', date: '2026-01-01', amount: 4000, in: { a: 1000, b: 1000, c: 1000, d: 1000 } },
      { type: 'sell', date: '2026-01-02', amount: 2000, out: { a: 2000 } },
      { type: 'trade', date: '2026-01-03', out: { b: 1000 }, in: { x: 1000 } },
      { id: 'SC', type: 'sell', date: '2026-01-04', amount: 2000, out: { c: 2000 } },
      { type: 'refund', date: '2026-01-05', reverses: 'SC', amount: 2000, in: { c: 2000 } },
    ])
    const ledger = buildLedger({ transactions, lines, discs })
    const touched = new Set(lines.map((l) => l.disc_id))
    expect(statusFixes(discs, ledger, touched)).toEqual([
      { id: 'a', status: 'sold' },
      { id: 'b', status: 'traded' },
      { id: 'c', status: 'owned' },
    ])
  })

  it('a deleted sale puts the disc back in the hut', () => {
    const discs = [mkDisc('a', { status: 'sold' })]
    const { transactions, lines } = build([
      { type: 'buy', date: '2026-01-01', amount: 1000, in: { a: 1000 } },
      { type: 'sell', date: '2026-01-02', amount: 2000, out: { a: 2000 }, deleted: true },
    ])
    const ledger = buildLedger({ transactions, lines, discs })
    expect(statusFixes(discs, ledger, new Set(['a']))).toEqual([{ id: 'a', status: 'owned' }])
  })
})

describe('transaction CSV', () => {
  it('one row per transaction with net and profit, oldest first', () => {
    const { transactions, lines } = build(FIXTURE_SPECS)
    const ledger = buildLedger({ transactions, lines, discs: FIXTURE_DISCS })
    const rows = transactionCsvRows(transactions, lines, new Map(FIXTURE_DISCS.map((d) => [d.id, d])), new Map(), ledger)
    expect(rows).toHaveLength(15)
    expect(rows[0]!.length).toBe(TX_CSV_HEADERS.length)
    const t6 = rows.find((r) => r[17] === 'T6')!
    expect(t6.slice(0, 3)).toEqual(['2026-09-28', 'sell', '-B (27); -C (23)'])
    expect(t6.slice(12, 15)).toEqual(['40.50', '36', '4.50']) // net 2187+1863, cost 1800*2, profit 387+63
    const t11 = rows.find((r) => r[17] === 'T11')!
    expect(t11.slice(12, 15)).toEqual(['-49.25', '-25', '-24.25'])
    const t13 = rows.find((r) => r[17] === 'T13')!
    expect(t13[14]).toBe('unknown cost')
  })
})
