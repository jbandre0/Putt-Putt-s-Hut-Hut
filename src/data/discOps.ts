// Multi-row disc operations shared by quick add, import and bulk actions.
import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { buildMoldIndex, findMold, type MoldSuggestion } from '../domain/catalog/suggest'
import { draft } from '../domain/defaults'
import { singleDiscBuy } from '../domain/transactions'
import type { Disc, Draft } from '../domain/types'
import type { DataAdapter } from './adapter'
import { useReady } from './DataProvider'
import { keys, useRows } from './hooks'

export interface SaveExtras {
  pricePaidCents?: number | null
  /** Notes put on the buy transaction. */
  buyNotes?: string | null
}

/**
 * Save new discs, record a purchase for each one with a price, and remember
 * molds the catalog doesn't know as custom molds.
 */
export async function saveNewDiscs(
  adapter: DataAdapter,
  items: Array<{ draft: Draft<'discs'> } & SaveExtras>,
  moldIndex: MoldSuggestion[],
): Promise<Disc[]> {
  const saved = (await adapter.upsert('discs', items.map((i) => i.draft))) as Disc[]

  const txs: Draft<'transactions'>[] = []
  const links: Draft<'transaction_discs'>[] = []
  for (const i of items) {
    if (i.pricePaidCents == null) continue
    const { tx, link } = singleDiscBuy(i.draft.id, i.pricePaidCents, { date: i.draft.acquired_on, notes: i.buyNotes ?? null })
    txs.push(tx)
    links.push(link)
  }
  if (txs.length) {
    await adapter.upsert('transactions', txs)
    await adapter.upsert('transaction_discs', links)
  }

  const known = new Set(moldIndex.filter((s) => s.source !== 'yours').map((s) => s.key))
  const newMolds = new Map<string, Draft<'mold_catalog'>>()
  for (const { draft: d } of items) {
    if (!d.mold || d.speed == null || !d.type) continue
    if (findMold(moldIndex, d.manufacturer, d.mold)?.source === 'catalog') continue
    const k = `${(d.manufacturer ?? '').toLowerCase()}|${d.mold.toLowerCase()}`
    if (known.has(k) || newMolds.has(k)) continue
    newMolds.set(
      k,
      draft('mold_catalog', {
        manufacturer: d.manufacturer ?? '',
        mold: d.mold,
        type: d.type,
        speed: d.speed,
        glide: d.glide,
        turn: d.turn,
        fade: d.fade,
      }),
    )
  }
  if (newMolds.size) {
    // A duplicate (unique index) is harmless here: skip quietly.
    await adapter.upsert('mold_catalog', [...newMolds.values()]).catch(() => undefined)
  }
  return saved
}

export function useMoldIndex(): MoldSuggestion[] {
  const discs = useRows('discs')
  const custom = useRows('mold_catalog')
  return useMemo(() => buildMoldIndex({ discs: discs.data ?? [], custom: custom.data ?? [] }), [discs.data, custom.data])
}

/** After a multi-row write, refresh everything it may have touched. */
export function useRefreshAfterBulk() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return () =>
    Promise.all(
      (['discs', 'locations', 'transactions', 'transaction_discs', 'mold_catalog'] as const).map((t) =>
        qc.invalidateQueries({ queryKey: keys.rows(adapter.householdId, t) }),
      ),
    )
}

/**
 * Undo adding discs: soft delete the discs and any purchase recorded with
 * them. Only for "I just added this by mistake", not for normal removal,
 * which keeps money history.
 */
export async function undoAddedDiscs(adapter: DataAdapter, discIds: string[]): Promise<void> {
  const ids = new Set(discIds)
  const links = (await adapter.list('transaction_discs')).filter((l) => ids.has(l.disc_id))
  const txIds = [...new Set(links.map((l) => l.transaction_id))]
  if (links.length) await adapter.delete('transaction_discs', links.map((l) => l.id))
  if (txIds.length) await adapter.delete('transactions', txIds)
  await adapter.delete('discs', discIds)
}

/** Apply the same change to many discs in a few requests instead of hundreds. */
export async function bulkPatchDiscs(
  adapter: DataAdapter,
  discs: Disc[],
  patch: (d: Disc) => Partial<Disc>,
): Promise<void> {
  const rows = discs.map((d) => {
    const { household_id: _h, updated_at: _u, version: _v, ...rest } = { ...d, ...patch(d) }
    void [_h, _u, _v]
    return rest as Draft<'discs'>
  })
  await adapter.upsert('discs', rows)
}
