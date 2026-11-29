// Client-side defaults that mirror the SQL column defaults, so a Draft can be
// built from a few fields and still be a complete row.
import type { Draft, TableName } from './types'

type DefaultsFor<T extends TableName> = Omit<Draft<T>, 'id'>

const DEFAULTS: { [T in TableName]: DefaultsFor<T> } = {
  locations: { name: '', kind: 'other', sort_order: 0, notes: null },
  platforms: { name: '', fee_bps: 0, fee_fixed_cents: 0, is_active: true, sort_order: 0, notes: null },
  mold_catalog: { manufacturer: '', mold: '', type: 'other', speed: null, glide: null, turn: null, fade: null },
  discs: {
    manufacturer: null, mold: null, plastic: null, weight_g: null, color: null, color_hex: null,
    stamp: null, notes: null, type: null,
    speed: null, glide: null, turn: null, fade: null,
    personal_speed: null, personal_glide: null, personal_turn: null, personal_fade: null,
    condition: null, condition_acquired: null, condition_updated_at: null, wear_notes: null,
    intent: 'keeper', status: 'owned', location_id: null, last_verified_at: null,
    photo_paths: [], tags: [], is_special: false, special_notes: null, is_draft: false,
    list_price_cents: null, listed_at: null, listing_url: null, listing_platform_id: null,
    estimated_value_cents: null,
    acquired_on: null, acquired_source_type: null, acquired_source_name: null, acquired_new: null,
    previous_owner: null, acquisition_notes: null,
  },
  disc_condition_log: {
    disc_id: '', logged_on: '', condition: null, wear_notes: null, flight_change_notes: null,
  },
  bags: { name: '', max_slots: 20, is_active: false, notes: null },
  bag_slots: { bag_id: '', disc_id: '', position: 0 },
  transactions: {
    occurred_on: '', type: 'buy', amount_cents: 0, fees_cents: 0, shipping_paid_cents: 0,
    shipping_collected_cents: 0, tax_cents: 0, other_costs_cents: 0, fees_refunded_cents: 0, platform_id: null,
    counterparty: null, notes: null, reverses_transaction_id: null, created_by: null,
  },
  transaction_discs: { transaction_id: '', disc_id: '', direction: 'in', allocated_cents: 0 },
  wishlist_items: {
    manufacturer: null, mold: null, plastic: null, target_price_cents: null, priority: 'someday',
    status: 'wanted', acquired_disc_id: null, acquired_transaction_id: null, notes: null,
  },
  inventory_audits: { location_id: null, bag_id: null, started_at: '', completed_at: null, notes: null },
  inventory_audit_items: { audit_id: '', disc_id: '', result: 'pending', found_location_id: null },
  saved_views: { name: '', scope: 'collection', filters: {}, sort_order: 0 },
}

export function newId(): string {
  return crypto.randomUUID()
}

export function todayIso(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Build a complete Draft for a table from a partial. Generates an id if missing. */
export function draft<T extends TableName>(table: T, partial: Partial<Draft<T>> = {}): Draft<T> {
  const base = structuredClone(DEFAULTS[table]) as Record<string, unknown>
  if (table === 'disc_condition_log' || table === 'transactions') base[table === 'transactions' ? 'occurred_on' : 'logged_on'] = todayIso()
  if (table === 'inventory_audits') base.started_at = new Date().toISOString()
  return { ...base, ...partial, id: partial.id ?? newId() } as Draft<T>
}

/** Column names for a table (used to strip unknown keys on import). */
export function columnsOf(table: TableName): string[] {
  return ['id', 'household_id', 'created_at', 'updated_at', 'deleted_at', 'version', ...Object.keys(DEFAULTS[table])]
}
