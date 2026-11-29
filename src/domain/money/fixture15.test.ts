// Phase 3 acceptance: 15 transactions, every expected number worked out by
// hand below (in cents). The dashboard must match these to the cent.
//
// Discs: A B C D E G I J are flips, F is a keeper, H was owned before the app
// (no purchase recorded), J is an unsold flip with no purchase recorded.
//
//  #   date        what                                           math
//  T1  2026-09-02  buy A $18.00 + ship $4.50 + tax $1.44           basis A = 1800+450+144 = 2394
//  T2  2026-09-05  buy lot B C D $45.00 + ship $9.00 (equal)       1500 each + 300 ship each = 1800 each
//  T3  2026-09-10  buy E $12.00 local                               basis E = 1200
//  T4  2026-09-12  buy F (keeper) $25.00 + tax $2.00                basis F = 2700
//  T5  2026-09-20  sell A ebay $34.99, +ship $6.00, fee $5.12,
//                  label $5.35                                      net 3499+600-512-535 = 3052, profit 658, 18 days
//  T6  2026-09-28  sell B+C fb $50.00 split 27.00/23.00, fee $2.50,
//                  labels $6.00, mailer $1.00                       fee 135/115, label 324/276, mailer 54/46
//                                                                   B net 2187 profit 387; C net 1863 profit 63; 23 days
//  T7  2026-10-03  buy G ebay $20.00 + ship $5.00                   basis G = 2500
//  T8  2026-10-08  trade D (fair $23) for I (fair $23), label $4     D: net 2300-400 = 1900, profit 100, 33 days; I basis 2300
//  T9  2026-10-15  sell E local $20.00                               net 2000, profit 800, 35 days
//  T10 2026-10-22  sell G ebay $40.00 +ship $7.00, fee $6.37,
//                  label $7.25                                      net 4000+700-637-725 = 3338, profit 838, 19 days
//  T11 2026-11-02  G returned: refund $47.00, fees credited $5.00,
//                  return label $7.25                               revenue -4000, fees -500, label 725, extra refund 700
//                                                                   net -4000+500-725-700 = -4925, cost -2500, profit -2425
//  T12 2026-11-10  sell F (keeper) fb $45.00                         net 4500, profit 1800, personal
//  T13 2026-11-15  sell H local $15.00 (no purchase recorded)        net 1500, cost unknown
//  T14 2026-11-20  sell I ebay $30.00 +ship $5.00, fee $4.40,
//                  label $5.00                                      net 3000+500-440-500 = 2560, profit 260, 43 days
//  T15 2026-11-25  partial refund on T14 $5.00 (scuff, kept disc)    net -500, profit -500
import { describe, expect, it } from 'vitest'
import { rng } from '../seed/generate'
import { businessKpis, byMonth, byPlatform, inventoryKpis } from './kpis'
import { buildLedger } from './ledger'
import { build, mkDisc, type TxSpec } from './testkit'

const discs = [
  mkDisc('A', { intent: 'flip', status: 'sold' }),
  mkDisc('B', { intent: 'flip', status: 'sold' }),
  mkDisc('C', { intent: 'flip', status: 'sold' }),
  mkDisc('D', { intent: 'flip', status: 'traded' }),
  mkDisc('E', { intent: 'flip', status: 'sold' }),
  mkDisc('F', { intent: 'keeper', status: 'sold' }),
  mkDisc('G', { intent: 'flip', status: 'owned' }),
  mkDisc('H', { intent: 'flip', status: 'sold' }),
  mkDisc('I', { intent: 'flip', status: 'sold' }),
  mkDisc('J', { intent: 'flip', status: 'owned' }),
]

const specs: TxSpec[] = [
  { id: 'T1', type: 'buy', date: '2026-09-02', amount: 1800, shipPaid: 450, tax: 144, platform: 'ebay', in: { A: 1800 } },
  { id: 'T2', type: 'buy', date: '2026-09-05', amount: 4500, shipPaid: 900, platform: 'fb', in: { B: 1500, C: 1500, D: 1500 } },
  { id: 'T3', type: 'buy', date: '2026-09-10', amount: 1200, platform: 'local', in: { E: 1200 } },
  { id: 'T4', type: 'buy', date: '2026-09-12', amount: 2500, tax: 200, in: { F: 2500 } },
  { id: 'T5', type: 'sell', date: '2026-09-20', amount: 3499, shipCollected: 600, fees: 512, shipPaid: 535, platform: 'ebay', out: { A: 3499 } },
  { id: 'T6', type: 'sell', date: '2026-09-28', amount: 5000, fees: 250, shipPaid: 600, other: 100, platform: 'fb', out: { B: 2700, C: 2300 } },
  { id: 'T7', type: 'buy', date: '2026-10-03', amount: 2000, shipPaid: 500, platform: 'ebay', in: { G: 2000 } },
  { id: 'T8', type: 'trade', date: '2026-10-08', shipPaid: 400, out: { D: 2300 }, in: { I: 2300 } },
  { id: 'T9', type: 'sell', date: '2026-10-15', amount: 2000, platform: 'local', out: { E: 2000 } },
  { id: 'T10', type: 'sell', date: '2026-10-22', amount: 4000, shipCollected: 700, fees: 637, shipPaid: 725, platform: 'ebay', out: { G: 4000 } },
  { id: 'T11', type: 'refund', date: '2026-11-02', reverses: 'T10', amount: 4700, feesRefunded: 500, shipPaid: 725, in: { G: 4700 } },
  { id: 'T12', type: 'sell', date: '2026-11-10', amount: 4500, platform: 'fb', out: { F: 4500 } },
  { id: 'T13', type: 'sell', date: '2026-11-15', amount: 1500, platform: 'local', out: { H: 1500 } },
  { id: 'T14', type: 'sell', date: '2026-11-20', amount: 3000, shipCollected: 500, fees: 440, shipPaid: 500, platform: 'ebay', out: { I: 3000 } },
  { id: 'T15', type: 'refund', date: '2026-11-25', reverses: 'T14', amount: 500 },
]

const { transactions, lines } = build(specs)
const ledger = buildLedger({ transactions, lines, discs })

describe('15-transaction hand-calculated fixture', () => {
  it('has 15 transactions and no warnings', () => {
    expect(transactions).toHaveLength(15)
    expect(ledger.warnings).toEqual([])
  })

  it('per-entry profits match the hand math', () => {
    const got = ledger.entries.map((e) => `${e.transactionId}:${e.discId}:${e.kind}:${e.netProceeds}:${e.profit}`)
    expect(got).toEqual([
      'T5:A:sale:3052:658',
      'T6:B:sale:2187:387',
      'T6:C:sale:1863:63',
      'T8:D:trade_out:1900:100',
      'T9:E:sale:2000:800',
      'T10:G:sale:3338:838',
      'T11:G:refund_return:-4925:-2425',
      'T12:F:sale:4500:1800',
      'T13:H:sale:1500:null',
      'T14:I:sale:2560:260',
      'T15:I:refund_partial:-500:-500',
    ])
  })

  it('all-time dashboard matches to the cent', () => {
    const k = businessKpis(ledger.entries, { from: null, to: null })
    expect(k).toEqual({
      // A B C D E G(+1) G(-1) F H I
      discsSold: 8,
      // 3499+2700+2300+2300+2000+4000-4000+4500+1500+3000
      revenue: 21799,
      shippingCollected: 1800, // 600+700+500
      fees: 1339, // 512+135+115+637-500+440
      shippingPaid: 3485, // 535+324+276+400+725+725+500
      shippingNet: -1685,
      otherCosts: 100, // 54+46
      refundAdjustments: 1200, // 700 (G extra refund) + 500 (I partial)
      netProceeds: 17475,
      cogs: 13994, // 2394+1800+1800+1800+1200+2500-2500+2700+2300+0
      realizedProfit: 1981, // 658+387+63+100+800+838-2425+1800+260-500
      margin: 1981 / 20299, // known-cost revenue excludes H's 1500
      roi: 1981 / 13994,
      unknownCostSales: 1,
      unknownCostNetProceeds: 1500,
      personalCollectionSales: 1,
      tradeSales: 1,
      avgDaysToSell: 194 / 7, // A18 B23 C23 D33 E35 G19 I43 (F is personal, H unknown)
    })
  })

  it('months', () => {
    expect(byMonth(ledger.entries, { from: null, to: null })).toEqual([
      { key: '2026-09', discsSold: 3, revenue: 8499, profit: 1108, unknownCost: 0 },
      { key: '2026-10', discsSold: 3, revenue: 8300, profit: 1738, unknownCost: 0 },
      { key: '2026-11', discsSold: 2, revenue: 5000, profit: -865, unknownCost: 1 },
    ])
  })

  it('a single month (November) matches', () => {
    const k = businessKpis(ledger.entries, { from: '2026-11-01', to: '2026-11-30' })
    expect(k).toMatchObject({ discsSold: 2, revenue: 5000, realizedProfit: -865, cogs: -2500 + 2700 + 2300 + 0, personalCollectionSales: 1 })
  })

  it('platforms', () => {
    const p = Object.fromEntries(byPlatform(ledger.entries, { from: null, to: null }).map((g) => [g.key, g.profit]))
    expect(p).toEqual({ ebay: 658 + 838 - 2425 + 260 - 500, fb: 387 + 63 + 1800, local: 800, none: 100 })
  })

  it('inventory: only G (returned, $25.00) and J (unknown cost) are unsold flips', () => {
    expect(inventoryKpis(discs, ledger)).toMatchObject({ flipCount: 2, inventoryAtCost: 2500, flipsWithUnknownCost: 1 })
  })

  it('cash check: profit + unknown-cost proceeds - stock still held = cash in hand', () => {
    // Cash out on buys: 2394 + 5400 + 1200 + 2700 + 2500 = 14194, trade label 400.
    // Cash in from sales/refunds: 3052+4050+2000+3338+4500+1500+2560-4925-500 = 15575.
    const cash = -14194 - 400 + 15575
    expect(cash).toBe(981)
    const k = businessKpis(ledger.entries, { from: null, to: null })
    expect(k.realizedProfit + k.unknownCostNetProceeds - 2500).toBe(cash)
  })
})

describe('no lost cents, random histories', () => {
  // Build random but valid histories and check the accounting identity:
  //   cash = realized profit + unknown-cost proceeds - cost of everything still held
  it('holds for 300 random histories', () => {
    const r = rng(2026)
    const cents = (max: number) => Math.floor(r() * max)
    const seen: Record<string, number> = {}
    for (let run = 0; run < 300; run++) {
      const ids = Array.from({ length: 8 }, (_, i) => `d${i}`)
      const ds = ids.map((id) => mkDisc(id, { intent: r() < 0.3 ? 'keeper' : 'flip' }))
      const held = new Set<string>()
      const sold = new Map<string, string>() // disc -> sale tx id
      const specs: TxSpec[] = []
      let cash = 0
      let day = 1
      for (let step = 0; step < 25; step++) {
        const date = `2026-${String(1 + Math.floor(day / 28)).padStart(2, '0')}-${String(1 + (day % 28)).padStart(2, '0')}`
        day++
        const free = ids.filter((id) => !held.has(id))
        const have = [...held]
        const roll = r()
        if (roll < 0.35 && free.length) {
          const pick = free.filter(() => r() < 0.5).slice(0, 3)
          if (!pick.length) pick.push(free[0]!)
          const shares = Object.fromEntries(pick.map((id) => [id, cents(4000)]))
          const amount = Object.values(shares).reduce((a, b) => a + b, 0)
          const sp = cents(900)
          const tax = cents(300)
          specs.push({ type: 'buy', date, amount, shipPaid: sp, tax, in: shares })
          cash -= amount + sp + tax
          pick.forEach((id) => {
            held.add(id)
            sold.delete(id)
          })
        } else if (roll < 0.75 && have.length) {
          const pick = have.filter(() => r() < 0.5).slice(0, 3)
          if (!pick.length) pick.push(have[0]!)
          const shares = Object.fromEntries(pick.map((id) => [id, cents(6000)]))
          const amount = Object.values(shares).reduce((a, b) => a + b, 0)
          const s = { sc: cents(800), fees: cents(900), sp: cents(900), other: cents(200) }
          const id = `s${run}-${step}`
          specs.push({ id, type: 'sell', date, amount, shipCollected: s.sc, fees: s.fees, shipPaid: s.sp, other: s.other, out: shares })
          cash += amount + s.sc - s.fees - s.sp - s.other
          pick.forEach((d) => {
            held.delete(d)
            sold.set(d, id)
          })
        } else if (roll < 0.85 && sold.size) {
          const [disc, saleId] = [...sold.entries()][Math.floor(r() * sold.size)]!
          const amount = cents(7000)
          const fr = cents(300)
          const sp = cents(800)
          specs.push({ type: 'refund', date, reverses: saleId, amount, feesRefunded: fr, shipPaid: sp, in: { [disc]: amount } })
          cash += -amount + fr - sp
          sold.delete(disc)
          held.add(disc)
          // other discs from that sale can no longer be returned against it safely in this generator
          for (const [d, s] of [...sold.entries()]) if (s === saleId) sold.delete(d)
        } else if (have.length && free.length) {
          const out = have[0]!
          const inn = free[0]!
          const v = cents(5000)
          const sp = cents(500)
          specs.push({ type: 'trade', date, shipPaid: sp, out: { [out]: v }, in: { [inn]: v } })
          cash -= sp
          held.delete(out)
          sold.delete(out)
          held.add(inn)
          sold.delete(inn)
        }
      }
      const { transactions, lines } = build(specs)
      const ledger = buildLedger({ transactions, lines, discs: ds })
      expect(ledger.warnings).toEqual([])
      const k = businessKpis(ledger.entries, { from: null, to: null })
      const stock = [...ledger.discs.values()].filter((s) => s.held === 'yes').reduce((a, s) => a + (s.basis ?? 0), 0)
      expect(k.realizedProfit + k.unknownCostNetProceeds - stock).toBe(cash)
      for (const e of ledger.entries) {
        seen[e.kind] = (seen[e.kind] ?? 0) + 1
        if (e.fromPersonalCollection) seen.personal = (seen.personal ?? 0) + 1
        for (const v of [e.revenue, e.fees, e.shippingPaid, e.netProceeds]) expect(Number.isSafeInteger(v)).toBe(true)
      }
    }
    // Make sure the random histories really exercised every path
    expect(seen.sale).toBeGreaterThan(500)
    expect(seen.refund_return).toBeGreaterThan(100)
    expect(seen.trade_out).toBeGreaterThan(50)
    expect(seen.personal).toBeGreaterThan(100)
  })
})
