// Dashboard numbers. Everything is derived from ledger entries (realized
// money) plus the current disc table (inventory). Ratios are plain numbers
// for display; every money total is integer cents.
import type { Disc, IsoDate, Uuid } from '../types'
import type { Entry, Ledger } from './ledger'

export interface DateRange {
  from: IsoDate | null
  to: IsoDate | null
}

export const inRange = (d: IsoDate, r: DateRange) => (!r.from || d >= r.from) && (!r.to || d <= r.to)

export interface BusinessKpis {
  /** Sales minus returns. */
  discsSold: number
  revenue: number
  shippingCollected: number
  fees: number
  shippingPaid: number
  /** Shipping collected minus shipping paid. */
  shippingNet: number
  otherCosts: number
  refundAdjustments: number
  netProceeds: number
  /** Cost of goods sold, known-cost entries only. */
  cogs: number
  /** Profit from entries with a known cost. */
  realizedProfit: number
  /** realizedProfit / revenue of the same known-cost entries. Null when no revenue. */
  margin: number | null
  /** realizedProfit / cogs. Null when cogs is zero. */
  roi: number | null
  /** Sales where the purchase cost is unknown (not counted in profit). */
  unknownCostSales: number
  unknownCostNetProceeds: number
  /** Sales of discs that were keepers (personal collection). */
  personalCollectionSales: number
  /** Trades count as sales at fair value (non-cash). */
  tradeSales: number
  avgDaysToSell: number | null
}

export function businessKpis(entries: Entry[], range: DateRange): BusinessKpis {
  const k: BusinessKpis = {
    discsSold: 0, revenue: 0, shippingCollected: 0, fees: 0, shippingPaid: 0, shippingNet: 0, otherCosts: 0,
    refundAdjustments: 0, netProceeds: 0, cogs: 0, realizedProfit: 0, margin: null, roi: null,
    unknownCostSales: 0, unknownCostNetProceeds: 0, personalCollectionSales: 0, tradeSales: 0, avgDaysToSell: null,
  }
  let knownRevenue = 0
  let daysSum = 0
  let daysN = 0
  for (const e of entries) {
    if (!inRange(e.date, range)) continue
    k.discsSold += e.saleCount
    k.revenue += e.revenue
    k.shippingCollected += e.shippingCollected
    k.fees += e.fees
    k.shippingPaid += e.shippingPaid
    k.otherCosts += e.otherCosts
    k.refundAdjustments += e.refundAdjustment
    k.netProceeds += e.netProceeds
    if (e.profit != null && e.costBasis != null) {
      k.cogs += e.costBasis
      k.realizedProfit += e.profit
      knownRevenue += e.revenue
    } else {
      k.unknownCostSales += e.saleCount
      k.unknownCostNetProceeds += e.netProceeds
    }
    if (e.fromPersonalCollection) k.personalCollectionSales += e.saleCount
    if (e.kind === 'trade_out') k.tradeSales += 1
    if ((e.kind === 'sale' || e.kind === 'trade_out') && e.daysHeld != null && !e.fromPersonalCollection) {
      daysSum += e.daysHeld
      daysN++
    }
  }
  k.shippingNet = k.shippingCollected - k.shippingPaid
  k.margin = knownRevenue > 0 ? k.realizedProfit / knownRevenue : null
  k.roi = k.cogs > 0 ? k.realizedProfit / k.cogs : null
  k.avgDaysToSell = daysN ? daysSum / daysN : null
  return k
}

export interface InventoryKpis {
  /** Unsold flip discs (owned or listed). */
  flipCount: number
  /** Sum of their cost basis, known costs only. */
  inventoryAtCost: number
  flipsWithUnknownCost: number
  /** Manual estimates, clearly an estimate. */
  estimatedValue: number
  estimatedCount: number
  listedCount: number
}

export function inventoryKpis(discs: Disc[], ledger: Ledger): InventoryKpis {
  const k: InventoryKpis = { flipCount: 0, inventoryAtCost: 0, flipsWithUnknownCost: 0, estimatedValue: 0, estimatedCount: 0, listedCount: 0 }
  for (const d of discs) {
    if (d.deleted_at || d.is_draft) continue
    if (d.status !== 'owned' && d.status !== 'listed') continue
    if (d.status === 'listed') k.listedCount++
    if (d.intent !== 'flip') continue // keepers are his collection, not stock
    k.flipCount++
    const basis = ledger.discs.get(d.id)?.basis
    if (basis == null) k.flipsWithUnknownCost++
    else k.inventoryAtCost += basis
    if (d.estimated_value_cents != null) {
      k.estimatedValue += d.estimated_value_cents
      k.estimatedCount++
    }
  }
  return k
}

/** Listings older than `days` as of `today`. */
export function staleListings(discs: Disc[], days: number, today: IsoDate): Array<{ disc: Disc; daysListed: number }> {
  const t = Date.parse(`${today}T00:00:00Z`)
  return discs
    .filter((d) => !d.deleted_at && d.status === 'listed' && d.listed_at)
    .map((d) => ({ disc: d, daysListed: Math.floor((t - Date.parse(d.listed_at!)) / 86_400_000) }))
    .filter((x) => x.daysListed >= days)
    .sort((a, b) => b.daysListed - a.daysListed)
}

export interface Group {
  key: string
  discsSold: number
  revenue: number
  profit: number
  unknownCost: number
}

function group(entries: Entry[], range: DateRange, keyOf: (e: Entry) => string): Group[] {
  const m = new Map<string, Group>()
  for (const e of entries) {
    if (!inRange(e.date, range)) continue
    const key = keyOf(e)
    const g = m.get(key) ?? { key, discsSold: 0, revenue: 0, profit: 0, unknownCost: 0 }
    g.discsSold += e.saleCount
    g.revenue += e.revenue
    if (e.profit != null) g.profit += e.profit
    else g.unknownCost += e.saleCount
    m.set(key, g)
  }
  return [...m.values()]
}

/** Profit by calendar month, oldest first ("2026-11"). */
export function byMonth(entries: Entry[], range: DateRange): Group[] {
  return group(entries, range, (e) => e.date.slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key))
}

export function byPlatform(entries: Entry[], range: DateRange): Group[] {
  return group(entries, range, (e) => e.platformId ?? 'none').sort((a, b) => b.profit - a.profit)
}

export function byMold(entries: Entry[], range: DateRange, discs: Map<Uuid, Disc>): Group[] {
  return group(entries, range, (e) => {
    const d = discs.get(e.discId)
    return d ? `${d.manufacturer ?? ''}|${d.mold ?? 'Unknown'}` : '|Unknown'
  }).sort((a, b) => b.profit - a.profit)
}

export function byManufacturer(entries: Entry[], range: DateRange, discs: Map<Uuid, Disc>): Group[] {
  return group(entries, range, (e) => discs.get(e.discId)?.manufacturer ?? 'Unknown').sort((a, b) => b.profit - a.profit)
}

/**
 * Sell-through for a period: flips sold in the range divided by flips that
 * were available (sold in range + still unsold now).
 */
export function sellThrough(entries: Entry[], range: DateRange, inventoryFlipCount: number): number | null {
  const sold = entries.filter((e) => inRange(e.date, range) && !e.fromPersonalCollection).reduce((a, e) => a + e.saleCount, 0)
  const denom = sold + inventoryFlipCount
  return denom > 0 ? sold / denom : null
}

/** Date range presets relative to `today` (YYYY-MM-DD). */
export function presetRange(preset: 'month' | '30d' | 'ytd' | 'all', today: IsoDate): DateRange {
  const [y, m] = today.split('-')
  if (preset === 'month') return { from: `${y}-${m}-01`, to: today }
  if (preset === 'ytd') return { from: `${y}-01-01`, to: today }
  if (preset === '30d') {
    const d = new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86_400_000)
    return { from: d.toISOString().slice(0, 10), to: today }
  }
  return { from: null, to: null }
}
