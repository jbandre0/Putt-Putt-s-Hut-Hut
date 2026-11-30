// Collection analytics: something to explore even when nothing is being
// bought or sold. Pure, built from discs plus the money ledger.
import { inCollection } from './discs'
import type { Ledger } from './money/ledger'
import type { Disc, DiscType } from './types'

export interface Count {
  key: string
  label: string
  count: number
}

export interface MoldCost {
  key: string
  label: string
  purchases: number
  avgCost: number // cents, rounded half up
}

export interface CollectionStats {
  total: number
  keepers: number
  flips: number
  special: number
  drafts: number
  /** Manual estimates over discs in the hut. */
  estimatedValue: number
  estimatedCount: number
  byType: Count[]
  byManufacturer: Count[]
  byMold: Count[]
  byPlastic: Count[]
  byCondition: Count[]
  mostCollected: Count | null
  mostCommonType: Count | null
  /** Discs added per month by date acquired ("YYYY-MM"), oldest first, with a running total. */
  growth: Array<{ key: string; added: number; total: number }>
  /** Discs in the hut with no date acquired (counted before the first month). */
  undated: number
  avgCostByMold: MoldCost[]
  mostBought: Count[]
  mostSold: Count[]
}

const TYPE_ORDER: DiscType[] = ['distance', 'fairway', 'midrange', 'putter', 'other']
const TYPE_LABEL: Record<DiscType, string> = { distance: 'Distance drivers', fairway: 'Fairway drivers', midrange: 'Midranges', putter: 'Putters', other: 'Other' }

const norm = (s: string | null | undefined) => (s ?? '').trim()
const moldKey = (d: Pick<Disc, 'manufacturer' | 'mold'>) => `${norm(d.manufacturer).toLowerCase()}|${norm(d.mold).toLowerCase()}`
const moldLabel = (d: Pick<Disc, 'manufacturer' | 'mold'>) => norm(d.mold) || 'Unknown mold'

function tally(discs: Disc[], keyOf: (d: Disc) => string | null, labelOf: (d: Disc) => string): Count[] {
  const m = new Map<string, Count>()
  for (const d of discs) {
    const key = keyOf(d)
    if (!key) continue
    const c = m.get(key) ?? { key, label: labelOf(d), count: 0 }
    c.count++
    m.set(key, c)
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export function collectionStats(allDiscs: Disc[], ledger: Ledger): CollectionStats {
  const discs = allDiscs.filter((d) => !d.deleted_at && inCollection(d))
  const real = discs.filter((d) => !d.is_draft)
  const byId = new Map(allDiscs.map((d) => [d.id, d]))

  const byType = TYPE_ORDER.map((t) => ({ key: t, label: TYPE_LABEL[t], count: real.filter((d) => (d.type ?? 'other') === t).length })).filter(
    (c) => c.count > 0,
  )
  const byManufacturer = tally(real, (d) => norm(d.manufacturer).toLowerCase() || null, (d) => norm(d.manufacturer))
  const byMold = tally(real, (d) => (norm(d.mold) ? moldKey(d) : null), moldLabel)
  const byPlastic = tally(real, (d) => (norm(d.plastic) ? `${norm(d.manufacturer).toLowerCase()}|${norm(d.plastic).toLowerCase()}` : null), (d) =>
    [norm(d.manufacturer), norm(d.plastic)].filter(Boolean).join(' '),
  )
  const byCondition = tally(real, (d) => d.condition, (d) => d.condition ?? '')

  // Growth by date acquired
  const months = new Map<string, number>()
  let undated = 0
  for (const d of real) {
    if (d.acquired_on) months.set(d.acquired_on.slice(0, 7), (months.get(d.acquired_on.slice(0, 7)) ?? 0) + 1)
    else undated++
  }
  let running = undated
  const growth = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, added]) => {
      running += added
      return { key, added, total: running }
    })

  // Average purchase cost by mold, from every recorded acquisition
  const costs = new Map<string, { label: string; sum: number; n: number }>()
  for (const a of ledger.acquisitions) {
    const d = byId.get(a.discId)
    if (!d || !norm(d.mold)) continue
    const k = moldKey(d)
    const c = costs.get(k) ?? { label: moldLabel(d), sum: 0, n: 0 }
    c.sum += a.basis
    c.n++
    costs.set(k, c)
  }
  const avgCostByMold = [...costs.entries()]
    .map(([key, c]) => ({ key, label: c.label, purchases: c.n, avgCost: Math.floor((2 * c.sum + c.n) / (2 * c.n)) }))
    .sort((a, b) => b.purchases - a.purchases || a.label.localeCompare(b.label))

  const countBy = (ids: string[]) =>
    tally(
      ids.map((id) => byId.get(id)).filter((d): d is Disc => !!d && !!norm(d.mold)),
      moldKey,
      moldLabel,
    )
  const mostBought = countBy(ledger.acquisitions.map((a) => a.discId))
  const mostSold = countBy(ledger.entries.filter((e) => e.kind === 'sale' || e.kind === 'trade_out').map((e) => e.discId))
  // Returns cancel sales
  for (const e of ledger.entries.filter((x) => x.kind === 'refund_return')) {
    const d = byId.get(e.discId)
    if (!d) continue
    const c = mostSold.find((x) => x.key === moldKey(d))
    if (c) c.count--
  }

  const estimated = real.filter((d) => d.estimated_value_cents != null)
  return {
    total: real.length,
    keepers: real.filter((d) => d.intent === 'keeper').length,
    flips: real.filter((d) => d.intent === 'flip').length,
    special: real.filter((d) => d.is_special).length,
    drafts: discs.length - real.length,
    estimatedValue: estimated.reduce((a, d) => a + d.estimated_value_cents!, 0),
    estimatedCount: estimated.length,
    byType,
    byManufacturer,
    byMold,
    byPlastic,
    byCondition,
    mostCollected: byManufacturer[0] ?? null,
    mostCommonType: [...byType].sort((a, b) => b.count - a.count)[0] ?? null,
    growth,
    undated,
    avgCostByMold,
    mostBought,
    mostSold: mostSold.filter((c) => c.count > 0).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  }
}
