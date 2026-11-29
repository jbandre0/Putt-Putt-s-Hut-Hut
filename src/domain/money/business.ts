// Small pure helpers for the business screens: fee prefill, the plain-language
// summary card, disc status from the ledger, and the tax-time CSV.
import { CONDITION_LABEL } from '../discs'
import type { Disc, DiscStatus, Platform, Transaction, TransactionDisc, Uuid } from '../types'
import { centsToInput, formatCentsShort } from './format'
import type { BusinessKpis } from './kpis'
import type { Ledger } from './ledger'

/**
 * Prefill for a sale's fee from a platform preset. Applied to the price plus
 * shipping collected (how most marketplaces charge). Only a suggestion: the
 * fee he actually paid is what gets saved.
 */
export function suggestedFee(platform: Pick<Platform, 'fee_bps' | 'fee_fixed_cents'> | null | undefined, priceCents: number, shippingCollectedCents = 0): number {
  if (!platform) return 0
  const base = priceCents + shippingCollectedCents
  if (base <= 0) return 0
  // Round half up to whole cents
  return Math.floor((base * platform.fee_bps + 5000) / 10000) + platform.fee_fixed_cents
}

export const DEFAULT_PLATFORMS: Array<Pick<Platform, 'name' | 'fee_bps' | 'fee_fixed_cents' | 'sort_order'>> = [
  { name: 'eBay', fee_bps: 0, fee_fixed_cents: 0, sort_order: 0 },
  { name: 'Facebook Marketplace', fee_bps: 0, fee_fixed_cents: 0, sort_order: 1 },
  { name: 'Local cash', fee_bps: 0, fee_fixed_cents: 0, sort_order: 2 },
]

/** "13.25%" from basis points, "13.25" for an input. */
export const bpsToPercent = (bps: number) => (bps / 100).toFixed(2).replace(/\.?0+$/, '')
export function percentToBps(s: string): number | null {
  const t = s.trim().replace('%', '')
  if (t === '') return 0
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0 || n > 100) return null
  return Math.round(n * 100)
}

/**
 * The summary card in plain language, e.g.
 * "This month: sold 14 discs, profit $212."
 */
export function rundownLines(k: BusinessKpis, rangeLabel: string, extras: { staleCount: number; listedCount: number; inventoryAtCost: number }): string[] {
  const lines: string[] = []
  const sold = k.discsSold
  if (sold === 0 && k.realizedProfit === 0) {
    lines.push(`${rangeLabel}: nothing sold yet.`)
  } else {
    const profitWord = k.realizedProfit >= 0 ? 'profit' : 'a loss of'
    lines.push(`${rangeLabel}: sold ${sold} disc${sold === 1 ? '' : 's'}, ${profitWord} ${formatCentsShort(Math.abs(k.realizedProfit))}.`)
  }
  if (k.unknownCostSales > 0) {
    lines.push(`${k.unknownCostSales} sale${k.unknownCostSales === 1 ? ' has' : 's have'} no purchase price recorded, so ${k.unknownCostSales === 1 ? "it isn't" : "they aren't"} in the profit.`)
  }
  if (extras.listedCount > 0) {
    lines.push(`${extras.listedCount} listed for sale right now${extras.staleCount ? `, ${extras.staleCount} sitting a while` : ''}.`)
  }
  if (extras.inventoryAtCost > 0) lines.push(`${formatCentsShort(extras.inventoryAtCost)} tied up in discs to flip.`)
  return lines
}

export interface StatusFix {
  id: Uuid
  status: DiscStatus
}

/**
 * Disc status should follow the money: a disc the ledger says was sold shows
 * as sold (or traded), and a disc that came back (return, deleted sale) goes
 * back to "In the hut". Only discs the ledger has touched are considered, and
 * statuses he set by hand for other reasons (lost, gifted, listed while held)
 * are left alone.
 */
export function statusFixes(discs: Disc[], ledger: Ledger, touched: ReadonlySet<Uuid>): StatusFix[] {
  const out: StatusFix[] = []
  for (const d of discs) {
    if (!touched.has(d.id) || d.deleted_at) continue
    const s = ledger.discs.get(d.id)
    const last = s?.entries.filter((e) => e.kind === 'sale' || e.kind === 'trade_out' || e.kind === 'refund_return').at(-1)
    if (s?.held === 'no' && last && (last.kind === 'sale' || last.kind === 'trade_out')) {
      const want: DiscStatus = last.kind === 'sale' ? 'sold' : 'traded'
      if (d.status !== want) out.push({ id: d.id, status: want })
    } else if ((d.status === 'sold' || d.status === 'traded') && s?.held !== 'no') {
      out.push({ id: d.id, status: 'owned' })
    }
  }
  return out
}

/** One row per transaction for the tax-time CSV. Money in dollars, plain numbers. */
export const TX_CSV_HEADERS = [
  'Date', 'Type', 'Discs', 'Platform', 'Counterparty', 'Amount', 'Fees', 'Shipping paid', 'Shipping collected',
  'Tax', 'Other costs', 'Fees refunded', 'Net', 'Cost of discs sold', 'Profit', 'Notes', 'Deleted', 'Transaction id',
] as const

export function transactionCsvRows(
  txs: Transaction[],
  lines: TransactionDisc[],
  discs: Map<Uuid, Disc>,
  platforms: Map<Uuid, Platform>,
  ledger: Ledger,
): string[][] {
  const linesBy = new Map<Uuid, TransactionDisc[]>()
  for (const l of lines) if (!l.deleted_at) linesBy.set(l.transaction_id, [...(linesBy.get(l.transaction_id) ?? []), l])
  const entriesBy = new Map<Uuid, Ledger['entries']>()
  for (const e of ledger.entries) entriesBy.set(e.transactionId, [...(entriesBy.get(e.transactionId) ?? []), e])
  const $ = (c: number) => centsToInput(c) || '0'
  return [...txs]
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at))
    .map((t) => {
      const ls = linesBy.get(t.id) ?? []
      const names = ls
        .map((l) => {
          const d = discs.get(l.disc_id)
          const name = [d?.manufacturer, d?.mold, d?.plastic, d?.weight_g ? `${d.weight_g}g` : null, d?.condition ? CONDITION_LABEL[d.condition] : null].filter(Boolean).join(' ')
          return `${l.direction === 'in' ? '+' : '-'}${name || 'disc'} (${$(l.allocated_cents)})`
        })
        .join('; ')
      const es = entriesBy.get(t.id) ?? []
      const net = es.reduce((a, e) => a + e.netProceeds, 0)
      const known = es.every((e) => e.costBasis != null)
      const cost = es.reduce((a, e) => a + (e.costBasis ?? 0), 0)
      const profit = es.reduce((a, e) => a + (e.profit ?? 0), 0)
      return [
        t.occurred_on,
        t.type,
        names,
        t.platform_id ? (platforms.get(t.platform_id)?.name ?? '') : '',
        t.counterparty ?? '',
        $(t.amount_cents),
        $(t.fees_cents),
        $(t.shipping_paid_cents),
        $(t.shipping_collected_cents),
        $(t.tax_cents),
        $(t.other_costs_cents),
        $(t.fees_refunded_cents),
        es.length ? centsToInput(net) : '',
        es.length && known ? centsToInput(cost) || '0' : '',
        es.length && known ? centsToInput(profit) || '0' : es.length ? 'unknown cost' : '',
        t.notes ?? '',
        t.deleted_at ? 'yes' : '',
        t.id,
      ]
    })
}
