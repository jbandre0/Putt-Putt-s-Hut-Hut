// Inventory audit: what to change once he has walked a shelf or a bag and
// tapped each disc as there or missing. Pure, so the outcome is tested.
import type { Disc, InventoryAuditItem, Uuid } from './types'

export type MissingAction = 'lost' | 'clear_location' | 'leave'

export interface AuditCounts {
  total: number
  pending: number
  verified: number
  missing: number
  misplaced: number
}

export function auditCounts(items: InventoryAuditItem[]): AuditCounts {
  const c: AuditCounts = { total: items.length, pending: 0, verified: 0, missing: 0, misplaced: 0 }
  for (const i of items) c[i.result]++
  return c
}

export interface AuditPlan {
  /** Disc changes to write. */
  discPatches: Array<{ id: Uuid; patch: Partial<Disc> }>
  /** For a bag audit: discs found in the bag that should be added to it. */
  addToBag: Uuid[]
}

/**
 * Turn results into changes.
 *  verified  -> last_verified_at = now
 *  missing   -> lost, location cleared, or left alone
 *  misplaced -> moved here (location audit) or added to the bag (bag audit),
 *               and counted as verified
 * Pending items are left alone.
 */
export function planAuditOutcome(
  items: InventoryAuditItem[],
  target: { locationId: Uuid | null; bagId: Uuid | null },
  opts: { missing: MissingAction; moveMisplaced: boolean },
  now: string,
): AuditPlan {
  const discPatches: AuditPlan['discPatches'] = []
  const addToBag: Uuid[] = []
  for (const i of items) {
    if (i.result === 'verified') {
      discPatches.push({ id: i.disc_id, patch: { last_verified_at: now } })
    } else if (i.result === 'missing') {
      if (opts.missing === 'lost') discPatches.push({ id: i.disc_id, patch: { status: 'lost' } })
      else if (opts.missing === 'clear_location' && target.locationId) discPatches.push({ id: i.disc_id, patch: { location_id: null } })
    } else if (i.result === 'misplaced') {
      const patch: Partial<Disc> = { last_verified_at: now }
      if (opts.moveMisplaced && target.locationId) patch.location_id = target.locationId
      if (opts.moveMisplaced && target.bagId) addToBag.push(i.disc_id)
      discPatches.push({ id: i.disc_id, patch })
    }
  }
  return { discPatches, addToBag }
}
