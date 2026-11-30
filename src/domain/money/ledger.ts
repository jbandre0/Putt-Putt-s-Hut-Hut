// The money engine. Replays every transaction in date order, tracks what
// each disc cost, and produces "entries": the realized money events that the
// dashboard adds up. Pure, deterministic, integer cents only.
//
// Rules (see DECISIONS.md D43 to D50):
//   Cost basis   = the disc's share of a purchase price + its share of that
//                  purchase's shipping, tax, fees and other costs. Shares
//                  follow allocated_cents (largest remainder, no lost cents).
//                  A disc's basis is reset each time it is acquired.
//   Net proceeds = sale price + shipping collected - fees - shipping paid
//                  - other costs (each split across the sold discs by price).
//   Profit       = net proceeds - cost basis. Unknown basis -> profit null.
//   Trade        = a sale of each outgoing disc at its fair value, and a
//                  purchase of each incoming disc at its fair value. The
//                  trade's fees, shipping and other costs count against the
//                  outgoing side.
//   Refund       = dated when it happens. A return reverses the sale (revenue
//                  and cost back out, disc back in inventory with its old
//                  basis) and records the extra money lost or kept. A refund
//                  without returned discs is a partial refund: a cost against
//                  that sale. A refund of a purchase sends the disc back.
//   Sales tax on a sale is ignored (the marketplace collects and pays it).
import type { Disc, IsoDate, Transaction, TransactionDisc, Uuid } from '../types'
import { allocate } from './allocate'

export type EntryKind = 'sale' | 'trade_out' | 'refund_return' | 'refund_partial' | 'purchase_return'

export interface Entry {
  key: string
  date: IsoDate
  transactionId: Uuid
  discId: Uuid
  kind: EntryKind
  platformId: Uuid | null
  /** +1 for a sale or trade out, -1 when a sale is reversed by a return. */
  saleCount: number
  revenue: number
  shippingCollected: number
  fees: number
  shippingPaid: number
  otherCosts: number
  /** Money refunded beyond the reversed sale price (negative = money back to him). */
  refundAdjustment: number
  netProceeds: number
  /** Cost of goods for this entry (negative when a return puts it back). Null if unknown. */
  costBasis: number | null
  profit: number | null
  fromPersonalCollection: boolean
  /** Days from acquiring to selling, for sales with a known purchase date. */
  daysHeld: number | null
}

export type WarningCode =
  | 'allocation_mismatch'
  | 'missing_lines'
  | 'sold_not_held'
  | 'reacquired_while_held'
  | 'refund_without_original'
  | 'refund_disc_not_in_sale'
  | 'refund_wrong_direction'

export interface LedgerWarning {
  code: WarningCode
  transactionId: Uuid
  discId?: Uuid
  message: string
}

export interface DiscMoney {
  discId: Uuid
  /** 'unknown' = never acquired in the app (owned before he started tracking). */
  held: 'yes' | 'no' | 'unknown'
  /** Current cost basis while held. Null when unknown or not held. */
  basis: number | null
  acquiredOn: IsoDate | null
  /** Every entry that touched this disc, oldest first. */
  entries: Entry[]
  /** Last realized sale, kept so a return can restore it. */
  lastSale: { transactionId: Uuid; price: number; basis: number | null; acquiredOn: IsoDate | null } | null
}

/** Every time a disc came in (buy or trade), with what it cost. */
export interface Acquisition {
  transactionId: Uuid
  discId: Uuid
  date: IsoDate
  kind: 'buy' | 'trade'
  basis: number
}

export interface Ledger {
  entries: Entry[]
  acquisitions: Acquisition[]
  discs: Map<Uuid, DiscMoney>
  warnings: LedgerWarning[]
}

const dayMs = 86_400_000
function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs)
}

/** Stable processing order: date, then entry time, then id. */
export function txOrder(a: Transaction, b: Transaction): number {
  return a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
}

export function buildLedger(input: { transactions: Transaction[]; lines: TransactionDisc[]; discs: Disc[] }): Ledger {
  const discInfo = new Map(input.discs.map((d) => [d.id, d]))
  const txs = input.transactions.filter((t) => !t.deleted_at).sort(txOrder)
  const txById = new Map(txs.map((t) => [t.id, t]))
  const linesByTx = new Map<Uuid, TransactionDisc[]>()
  for (const l of input.lines) {
    if (l.deleted_at) continue
    const arr = linesByTx.get(l.transaction_id) ?? []
    arr.push(l)
    linesByTx.set(l.transaction_id, arr)
  }
  // Deterministic line order inside a transaction
  for (const arr of linesByTx.values()) arr.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))

  const states = new Map<Uuid, DiscMoney>()
  const state = (id: Uuid): DiscMoney => {
    let s = states.get(id)
    if (!s) {
      s = { discId: id, held: 'unknown', basis: null, acquiredOn: null, entries: [], lastSale: null }
      states.set(id, s)
    }
    return s
  }
  const entries: Entry[] = []
  const acquisitions: Acquisition[] = []
  const warnings: LedgerWarning[] = []
  const warn = (code: WarningCode, t: Transaction, message: string, discId?: Uuid) => warnings.push({ code, transactionId: t.id, discId, message })
  const push = (e: Entry) => {
    entries.push(e)
    state(e.discId).entries.push(e)
  }
  const isKeeper = (id: Uuid) => discInfo.get(id)?.intent === 'keeper'

  function acquire(t: Transaction, ins: TransactionDisc[], extrasTotal: number) {
    const extras = allocate(extrasTotal, ins.map((l) => l.allocated_cents))
    ins.forEach((l, i) => {
      const s = state(l.disc_id)
      if (s.held === 'yes') warn('reacquired_while_held', t, 'Disc bought again while the app thinks it is still owned. The newer cost is used.', l.disc_id)
      s.held = 'yes'
      s.basis = l.allocated_cents + extras[i]!
      s.acquiredOn = t.occurred_on
      acquisitions.push({ transactionId: t.id, discId: l.disc_id, date: t.occurred_on, kind: t.type === 'trade' ? 'trade' : 'buy', basis: s.basis })
      // Once it is back in hand, an older sale can no longer be returned.
      s.lastSale = null
    })
  }

  function sell(t: Transaction, outs: TransactionDisc[], kind: 'sale' | 'trade_out') {
    const w = outs.map((l) => l.allocated_cents)
    const sc = kind === 'sale' ? allocate(t.shipping_collected_cents, w) : outs.map(() => 0)
    const fees = allocate(t.fees_cents, w)
    const sp = allocate(t.shipping_paid_cents, w)
    const other = allocate(t.other_costs_cents, w)
    outs.forEach((l, i) => {
      const s = state(l.disc_id)
      let basis: number | null = s.held === 'yes' ? s.basis : null
      if (s.held === 'no') {
        warn('sold_not_held', t, 'Disc sold again without being bought back. Its cost is unknown for this sale.', l.disc_id)
        basis = null
      }
      const revenue = l.allocated_cents
      const net = revenue + sc[i]! - fees[i]! - sp[i]! - other[i]!
      const personal = isKeeper(l.disc_id)
      push({
        key: `${t.id}:${l.disc_id}:${kind}`,
        date: t.occurred_on,
        transactionId: t.id,
        discId: l.disc_id,
        kind,
        platformId: t.platform_id,
        saleCount: 1,
        revenue,
        shippingCollected: sc[i]!,
        fees: fees[i]!,
        shippingPaid: sp[i]!,
        otherCosts: other[i]!,
        refundAdjustment: 0,
        netProceeds: net,
        costBasis: basis,
        profit: basis == null ? null : net - basis,
        fromPersonalCollection: personal,
        daysHeld: s.acquiredOn ? daysBetween(s.acquiredOn, t.occurred_on) : null,
      })
      s.lastSale = { transactionId: t.id, price: revenue, basis, acquiredOn: s.acquiredOn }
      s.held = 'no'
      s.basis = null
    })
  }

  for (const t of txs) {
    const lines = linesByTx.get(t.id) ?? []
    const ins = lines.filter((l) => l.direction === 'in')
    const outs = lines.filter((l) => l.direction === 'out')
    const allocSum = (ls: TransactionDisc[]) => ls.reduce((a, l) => a + l.allocated_cents, 0)

    switch (t.type) {
      case 'buy': {
        if (!ins.length) {
          warn('missing_lines', t, 'Purchase has no discs attached.')
          break
        }
        if (allocSum(ins) !== t.amount_cents) {
          warn('allocation_mismatch', t, `Disc shares add up to ${allocSum(ins)} but the price is ${t.amount_cents}.`)
        }
        acquire(t, ins, t.shipping_paid_cents + t.tax_cents + t.fees_cents + t.other_costs_cents)
        break
      }
      case 'sell': {
        if (!outs.length) {
          warn('missing_lines', t, 'Sale has no discs attached.')
          break
        }
        if (allocSum(outs) !== t.amount_cents) {
          warn('allocation_mismatch', t, `Disc shares add up to ${allocSum(outs)} but the sale price is ${t.amount_cents}.`)
        }
        sell(t, outs, 'sale')
        break
      }
      case 'trade': {
        if (!outs.length || !ins.length) {
          warn('missing_lines', t, 'A trade needs at least one disc going out and one coming in.')
        }
        if (outs.length) sell(t, outs, 'trade_out')
        if (ins.length) acquire(t, ins, t.tax_cents)
        break
      }
      case 'refund': {
        const orig = t.reverses_transaction_id ? txById.get(t.reverses_transaction_id) : undefined
        if (!orig) {
          warn('refund_without_original', t, 'Refund is not linked to a sale or purchase that exists.')
          break
        }
        const origOuts = (linesByTx.get(orig.id) ?? []).filter((l) => l.direction === 'out')
        const origIns = (linesByTx.get(orig.id) ?? []).filter((l) => l.direction === 'in')

        if (orig.type === 'buy') {
          // Purchase return: discs go back to the seller, money comes back.
          if (ins.length) warn('refund_wrong_direction', t, 'A purchase return lists discs going out, not in.')
          const back = outs.filter((l) => origIns.some((o) => o.disc_id === l.disc_id))
          if (back.length !== outs.length) warn('refund_disc_not_in_sale', t, 'A returned disc was not part of that purchase.')
          if (!back.length) break
          const w = back.map((l) => l.allocated_cents)
          const sp = allocate(t.shipping_paid_cents, w)
          const other = allocate(t.other_costs_cents, w)
          back.forEach((l, i) => {
            const s = state(l.disc_id)
            const basis = s.held === 'yes' ? s.basis : null
            const net = l.allocated_cents - sp[i]! - other[i]!
            push({
              key: `${t.id}:${l.disc_id}:purchase_return`,
              date: t.occurred_on,
              transactionId: t.id,
              discId: l.disc_id,
              kind: 'purchase_return',
              platformId: t.platform_id ?? orig.platform_id,
              saleCount: 0,
              revenue: 0,
              shippingCollected: 0,
              fees: 0,
              shippingPaid: sp[i]!,
              otherCosts: other[i]!,
              refundAdjustment: -l.allocated_cents,
              netProceeds: net,
              costBasis: basis,
              profit: basis == null ? null : net - basis,
              fromPersonalCollection: isKeeper(l.disc_id),
              daysHeld: null,
            })
            s.held = 'no'
            s.basis = null
          })
          break
        }

        // Refund of a sale or trade
        if (outs.length) warn('refund_wrong_direction', t, 'A sale refund lists returned discs coming in, not going out.')
        if (ins.length) {
          // Return: the buyer sent discs back.
          const returned = ins.filter((l) => {
            const ok = origOuts.some((o) => o.disc_id === l.disc_id) && state(l.disc_id).lastSale?.transactionId === orig.id
            if (!ok) warn('refund_disc_not_in_sale', t, 'A returned disc was not sold in that sale (or was already returned).', l.disc_id)
            return ok
          })
          if (!returned.length) break
          const w = returned.map((l) => l.allocated_cents)
          const fr = allocate(t.fees_refunded_cents, w)
          const sp = allocate(t.shipping_paid_cents, w)
          const other = allocate(t.other_costs_cents, w)
          returned.forEach((l, i) => {
            const s = state(l.disc_id)
            const sale = s.lastSale!
            const revenue = -sale.price
            const adj = l.allocated_cents - sale.price
            const net = revenue - -fr[i]! - sp[i]! - other[i]! - adj
            const cost = sale.basis == null ? null : -sale.basis
            push({
              key: `${t.id}:${l.disc_id}:refund_return`,
              date: t.occurred_on,
              transactionId: t.id,
              discId: l.disc_id,
              kind: 'refund_return',
              platformId: orig.platform_id,
              saleCount: -1,
              revenue,
              shippingCollected: 0,
              fees: -fr[i]!,
              shippingPaid: sp[i]!,
              otherCosts: other[i]!,
              refundAdjustment: adj,
              netProceeds: net,
              costBasis: cost,
              profit: cost == null ? null : net - cost,
              fromPersonalCollection: isKeeper(l.disc_id),
              daysHeld: null,
            })
            // Back in inventory with the cost it had before the sale
            s.held = sale.basis == null && sale.acquiredOn == null ? 'unknown' : 'yes'
            s.basis = sale.basis
            s.acquiredOn = sale.acquiredOn
            s.lastSale = null
          })
        } else {
          // Partial refund: money back to the buyer, discs stay sold.
          if (!origOuts.length) break
          const w = origOuts.map((l) => l.allocated_cents)
          const paid = allocate(t.amount_cents, w)
          const fr = allocate(t.fees_refunded_cents, w)
          const sp = allocate(t.shipping_paid_cents, w)
          const other = allocate(t.other_costs_cents, w)
          origOuts.forEach((l, i) => {
            const origEntry = entries.find((e) => e.transactionId === orig.id && e.discId === l.disc_id)
            const known = origEntry ? origEntry.costBasis != null : true
            const net = fr[i]! - sp[i]! - other[i]! - paid[i]!
            push({
              key: `${t.id}:${l.disc_id}:refund_partial`,
              date: t.occurred_on,
              transactionId: t.id,
              discId: l.disc_id,
              kind: 'refund_partial',
              platformId: orig.platform_id,
              saleCount: 0,
              revenue: 0,
              shippingCollected: 0,
              fees: -fr[i]!,
              shippingPaid: sp[i]!,
              otherCosts: other[i]!,
              refundAdjustment: paid[i]!,
              netProceeds: net,
              costBasis: known ? 0 : null,
              profit: known ? net : null,
              fromPersonalCollection: isKeeper(l.disc_id),
              daysHeld: null,
            })
          })
        }
        break
      }
    }
  }

  return { entries, acquisitions, discs: states, warnings }
}
