// Pure logic shared by every adapter's importAll: rewrite rows from an export
// bundle so they belong to the target household, in a safe write order.
import { columnsOf } from '../domain/defaults'
import { TABLE_ORDER, type RowOf, type TableName, type Uuid } from '../domain/types'
import type { ExportBundle } from './adapter'

export interface ImportStep<T extends TableName = TableName> {
  table: T
  rows: RowOf<T>[]
}

function pick(row: Record<string, unknown>, cols: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const c of cols) if (c in row) out[c] = row[c]
  return out
}

/** Originals before the refunds that reverse them, so the self-FK holds. */
function orderTransactions(rows: RowOf<'transactions'>[]): RowOf<'transactions'>[] {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const done = new Set<string>()
  const out: RowOf<'transactions'>[] = []
  const visit = (r: RowOf<'transactions'>, depth: number) => {
    if (done.has(r.id) || depth > rows.length) return
    const parent = r.reverses_transaction_id ? byId.get(r.reverses_transaction_id) : undefined
    if (parent) visit(parent, depth + 1)
    done.add(r.id)
    out.push(r)
  }
  for (const r of rows) visit(r, 0)
  return out
}

export function planImport(bundle: ExportBundle, targetHouseholdId: Uuid): ImportStep[] {
  const source = bundle.sourceHouseholdId
  const steps: ImportStep[] = []
  for (const table of TABLE_ORDER) {
    const cols = columnsOf(table)
    let rows = (bundle.tables[table] ?? []) as unknown as Record<string, unknown>[]
    // Global catalog rows belong to nobody; never import them.
    if (table === 'mold_catalog') rows = rows.filter((r) => r.household_id != null)
    let mapped = rows.map((r) => {
      const row = pick(r, cols)
      row.household_id = targetHouseholdId
      if (table === 'discs' && Array.isArray(row.photo_paths)) {
        row.photo_paths = (row.photo_paths as string[]).map((p) =>
          p.startsWith(`${source}/`) ? `${targetHouseholdId}/${p.slice(source.length + 1)}` : p,
        )
      }
      return row
    }) as unknown as RowOf<typeof table>[]
    if (table === 'transactions') mapped = orderTransactions(mapped as RowOf<'transactions'>[]) as typeof mapped
    steps.push({ table, rows: mapped })
  }
  return steps
}
