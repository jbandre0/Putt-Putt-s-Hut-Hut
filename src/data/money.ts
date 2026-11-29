// Money writes and the live ledger. Every write goes: new discs, then the
// transaction, then its disc lines, then disc changes, then a status check
// so each disc's status matches what the ledger says happened.
import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { draft, newId } from '../domain/defaults'
import { DEFAULT_PLATFORMS, statusFixes } from '../domain/money/business'
import { FIXTURE_DISCS, FIXTURE_SPECS } from '../domain/money/fixture15'
import { buildLedger, type Ledger } from '../domain/money/ledger'
import { SEED_TAG } from '../domain/seed/generate'
import type { Disc, Draft, Platform, Transaction, TransactionDisc, Uuid } from '../domain/types'
import type { DataAdapter } from './adapter'
import { useReady } from './DataProvider'
import { keys, useRows } from './hooks'

export interface MoneyData {
  ledger: Ledger
  transactions: Transaction[]
  lines: TransactionDisc[]
  discs: Disc[]
  discById: Map<Uuid, Disc>
  platforms: Platform[]
  platformById: Map<Uuid, Platform>
  isLoading: boolean
}

export function useMoney(): MoneyData {
  const txs = useRows('transactions')
  const lines = useRows('transaction_discs')
  const discs = useRows('discs')
  const platforms = useRows('platforms')
  return useMemo(() => {
    const d = discs.data ?? []
    const t = txs.data ?? []
    const l = lines.data ?? []
    const p = (platforms.data ?? []).slice().sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    return {
      ledger: buildLedger({ transactions: t, lines: l, discs: d }),
      transactions: t,
      lines: l,
      discs: d,
      discById: new Map(d.map((x) => [x.id, x])),
      platforms: p,
      platformById: new Map(p.map((x) => [x.id, x])),
      isLoading: txs.isLoading || lines.isLoading || discs.isLoading || platforms.isLoading,
    }
  }, [txs.data, lines.data, discs.data, platforms.data, txs.isLoading, lines.isLoading, discs.isLoading, platforms.isLoading])
}

export function useMoneyRefresh() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return () =>
    Promise.all(
      (['transactions', 'transaction_discs', 'discs', 'platforms', 'wishlist_items'] as const).map((t) =>
        qc.invalidateQueries({ queryKey: keys.rows(adapter.householdId, t) }),
      ),
    )
}

/** Make disc statuses agree with the ledger for the given discs. */
export async function syncStatuses(adapter: DataAdapter, discIds: Iterable<Uuid>): Promise<void> {
  const touched = new Set(discIds)
  if (!touched.size) return
  const [transactions, lines, discs] = await Promise.all([adapter.list('transactions'), adapter.list('transaction_discs'), adapter.list('discs')])
  const ledger = buildLedger({ transactions, lines, discs })
  for (const fix of statusFixes(discs, ledger, touched)) {
    await adapter.update('discs', fix.id, { status: fix.status })
  }
}

export interface MoneyWrite {
  tx: Draft<'transactions'>
  lines: Array<Omit<Draft<'transaction_discs'>, 'id' | 'transaction_id'>>
  newDiscs?: Draft<'discs'>[]
  discPatches?: Array<{ id: Uuid; patch: Partial<Disc> }>
}

export async function saveMoney(adapter: DataAdapter, w: MoneyWrite): Promise<Transaction> {
  if (w.newDiscs?.length) await adapter.upsert('discs', w.newDiscs)
  const [tx] = await adapter.upsert('transactions', w.tx)
  if (w.lines.length) {
    await adapter.upsert(
      'transaction_discs',
      w.lines.map((l) => draft('transaction_discs', { ...l, transaction_id: tx!.id })),
    )
  }
  for (const p of w.discPatches ?? []) await adapter.update('discs', p.id, p.patch)
  await syncStatuses(adapter, w.lines.map((l) => l.disc_id))
  return tx!
}

/** Soft delete a transaction and its lines. Returns an undo. */
export async function deleteTransaction(adapter: DataAdapter, tx: Transaction, lines: TransactionDisc[]): Promise<() => Promise<void>> {
  const mine = lines.filter((l) => l.transaction_id === tx.id)
  await adapter.delete('transaction_discs', mine.map((l) => l.id))
  await adapter.delete('transactions', tx.id)
  await syncStatuses(adapter, mine.map((l) => l.disc_id))
  return () => restoreTransaction(adapter, tx.id)
}

export async function restoreTransaction(adapter: DataAdapter, txId: Uuid): Promise<void> {
  const lines = (await adapter.list('transaction_discs', { includeDeleted: true })).filter((l) => l.transaction_id === txId)
  await adapter.restore('transactions', txId)
  await adapter.restore('transaction_discs', lines.map((l) => l.id))
  await syncStatuses(adapter, lines.map((l) => l.disc_id))
}

/** First visit to Business: create the usual platforms (fees at 0 until he sets them). */
export async function ensurePlatforms(adapter: DataAdapter): Promise<boolean> {
  const all = await adapter.list('platforms', { includeDeleted: true })
  if (all.length) return false
  await adapter.upsert('platforms', DEFAULT_PLATFORMS.map((p) => draft('platforms', p)))
  return true
}

/**
 * Testing tool: load the hand-checked 15-transaction example with fresh ids.
 * Discs are tagged as test data so "Remove test data" clears them.
 */
export async function loadMoneyFixture(adapter: DataAdapter): Promise<void> {
  await ensurePlatforms(adapter)
  const platforms = await adapter.list('platforms')
  const platformFor = (key: string | undefined) => {
    if (!key) return null
    const name = key === 'ebay' ? 'eBay' : key === 'fb' ? 'Facebook Marketplace' : 'Local cash'
    return platforms.find((p) => p.name === name)?.id ?? null
  }
  const idOf = new Map<string, string>()
  const discId = (k: string) => idOf.get(k) ?? (idOf.set(k, newId()), idOf.get(k)!)
  const discs = FIXTURE_DISCS.map((d) =>
    draft('discs', {
      id: discId(d.id),
      mold: `Test disc ${d.id}`,
      manufacturer: 'Fixture',
      intent: d.intent,
      status: d.status,
      tags: [SEED_TAG, 'money-fixture'],
    }),
  )
  await adapter.upsert('discs', discs)
  const txId = new Map<string, string>()
  for (const s of FIXTURE_SPECS) {
    const id = newId()
    txId.set(s.id!, id)
    await adapter.upsert(
      'transactions',
      draft('transactions', {
        id,
        type: s.type,
        occurred_on: s.date,
        amount_cents: s.amount ?? 0,
        fees_cents: s.fees ?? 0,
        shipping_paid_cents: s.shipPaid ?? 0,
        shipping_collected_cents: s.shipCollected ?? 0,
        tax_cents: s.tax ?? 0,
        other_costs_cents: s.other ?? 0,
        fees_refunded_cents: s.feesRefunded ?? 0,
        platform_id: platformFor(s.platform),
        reverses_transaction_id: s.reverses ? txId.get(s.reverses)! : null,
        notes: `Money test ${s.id}`,
      }),
    )
    const ls = [
      ...Object.entries(s.in ?? {}).map(([k, c]) => draft('transaction_discs', { transaction_id: id, disc_id: discId(k), direction: 'in', allocated_cents: c })),
      ...Object.entries(s.out ?? {}).map(([k, c]) => draft('transaction_discs', { transaction_id: id, disc_id: discId(k), direction: 'out', allocated_cents: c })),
    ]
    if (ls.length) await adapter.upsert('transaction_discs', ls)
  }
}

/** Remove the money fixture (soft delete its transactions too). */
export async function removeMoneyFixture(adapter: DataAdapter): Promise<number> {
  const discs = (await adapter.list('discs')).filter((d) => d.tags.includes('money-fixture'))
  const ids = new Set(discs.map((d) => d.id))
  const lines = (await adapter.list('transaction_discs')).filter((l) => ids.has(l.disc_id))
  const txIds = new Set(lines.map((l) => l.transaction_id))
  const allLines = (await adapter.list('transaction_discs')).filter((l) => txIds.has(l.transaction_id))
  await adapter.delete('transaction_discs', allLines.map((l) => l.id))
  await adapter.delete('transactions', [...txIds])
  await adapter.delete('discs', [...ids])
  return txIds.size
}
