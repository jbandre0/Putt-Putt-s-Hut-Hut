// Tiny builder for money tests: write a scenario as a list of transactions
// with plain dollar-free cents and get rows the engine understands.
import { draft } from '../defaults'
import type { Disc, Transaction, TransactionDisc } from '../types'

let seq = 0

export function mkDisc(id: string, p: Partial<Disc> = {}): Disc {
  return {
    ...(draft('discs', { mold: id, ...p }) as Disc),
    id,
    household_id: 'h',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    deleted_at: null,
    version: 1,
  }
}

export interface TxSpec {
  id?: string
  type: Transaction['type']
  date: string
  amount?: number
  fees?: number
  shipPaid?: number
  shipCollected?: number
  tax?: number
  other?: number
  feesRefunded?: number
  platform?: string
  reverses?: string
  deleted?: boolean
  /** disc id -> allocated cents, for discs coming in */
  in?: Record<string, number>
  /** disc id -> allocated cents, for discs going out */
  out?: Record<string, number>
}

export function build(specs: TxSpec[]): { transactions: Transaction[]; lines: TransactionDisc[] } {
  const transactions: Transaction[] = []
  const lines: TransactionDisc[] = []
  for (const s of specs) {
    const n = ++seq
    const created = `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}.${String(n).padStart(3, '0')}Z`
    const t = {
      ...(draft('transactions', {
        id: s.id ?? `t${n}`,
        type: s.type,
        occurred_on: s.date,
        amount_cents: s.amount ?? 0,
        fees_cents: s.fees ?? 0,
        shipping_paid_cents: s.shipPaid ?? 0,
        shipping_collected_cents: s.shipCollected ?? 0,
        tax_cents: s.tax ?? 0,
        other_costs_cents: s.other ?? 0,
        fees_refunded_cents: s.feesRefunded ?? 0,
        platform_id: s.platform ?? null,
        reverses_transaction_id: s.reverses ?? null,
      }) as Transaction),
      household_id: 'h',
      created_at: created,
      updated_at: created,
      deleted_at: s.deleted ? created : null,
      version: 1,
    }
    transactions.push(t)
    for (const [dir, map] of [['in', s.in], ['out', s.out]] as const) {
      for (const [disc, cents] of Object.entries(map ?? {})) {
        lines.push({
          ...(draft('transaction_discs', { transaction_id: t.id, disc_id: disc, direction: dir, allocated_cents: cents }) as TransactionDisc),
          household_id: 'h',
          created_at: `${created}${disc}`,
          updated_at: created,
          deleted_at: null,
          version: 1,
        })
      }
    }
  }
  return { transactions, lines }
}
