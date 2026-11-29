// Bag writes that touch several rows.
import { draft } from '../domain/defaults'
import type { Bag, BagSlot, Uuid } from '../domain/types'
import type { DataAdapter } from './adapter'

export async function addToBag(adapter: DataAdapter, bagId: Uuid, discIds: Uuid[], slots: BagSlot[]): Promise<void> {
  const current = slots.filter((s) => s.bag_id === bagId)
  const have = new Set(current.map((s) => s.disc_id))
  let pos = current.reduce((m, s) => Math.max(m, s.position), -1)
  const rows = discIds.filter((id) => !have.has(id)).map((disc_id) => draft('bag_slots', { bag_id: bagId, disc_id, position: ++pos }))
  if (rows.length) await adapter.upsert('bag_slots', rows)
}

export async function removeFromBag(adapter: DataAdapter, slotIds: Uuid[]): Promise<void> {
  if (slotIds.length) await adapter.delete('bag_slots', slotIds)
}

/** Only one bag can be active (a database rule), so switch the old one off first. */
export async function setActiveBag(adapter: DataAdapter, bags: Bag[], bagId: Uuid | null): Promise<void> {
  for (const b of bags) if (b.is_active && b.id !== bagId) await adapter.update('bags', b.id, { is_active: false })
  if (bagId) await adapter.update('bags', bagId, { is_active: true })
}

export async function duplicateBag(adapter: DataAdapter, bag: Bag, slots: BagSlot[]): Promise<Bag> {
  const [copy] = await adapter.upsert('bags', draft('bags', { name: `${bag.name} copy`, max_slots: bag.max_slots, notes: bag.notes }))
  const mine = slots.filter((s) => s.bag_id === bag.id).sort((a, b) => a.position - b.position)
  if (mine.length) {
    await adapter.upsert('bag_slots', mine.map((s, i) => draft('bag_slots', { bag_id: copy!.id, disc_id: s.disc_id, position: i })))
  }
  return copy!
}

export async function deleteBag(adapter: DataAdapter, bag: Bag, slots: BagSlot[]): Promise<() => Promise<void>> {
  const slotIds = slots.filter((s) => s.bag_id === bag.id).map((s) => s.id)
  if (bag.is_active) await adapter.update('bags', bag.id, { is_active: false })
  await adapter.delete('bag_slots', slotIds)
  await adapter.delete('bags', bag.id)
  return async () => {
    await adapter.restore('bags', bag.id)
    await adapter.restore('bag_slots', slotIds)
  }
}
