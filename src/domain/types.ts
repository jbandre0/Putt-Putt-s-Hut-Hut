// TypeScript mirror of supabase/migrations/0001_schema.sql.
// Keep these in sync with the SQL. Money is integer cents, dates are ISO
// strings (YYYY-MM-DD for dates, full ISO for timestamps), ids are UUIDs.

export type Uuid = string
export type IsoDate = string // YYYY-MM-DD
export type IsoTimestamp = string
export type Cents = number

export type DiscType = 'putter' | 'midrange' | 'fairway' | 'distance' | 'other'
export type Condition = 'new' | 'like_new' | 'good' | 'fair' | 'beat_in' | 'ruined'
export type Intent = 'keeper' | 'flip'
export type DiscStatus = 'owned' | 'listed' | 'sold' | 'traded' | 'gifted' | 'lost'
export type LocationKind = 'shelf' | 'bag' | 'car' | 'storage' | 'shipped' | 'other'
export type SourceType = 'retailer' | 'tournament' | 'individual' | 'trade' | 'gift' | 'other' | 'unknown'
export type TransactionType = 'buy' | 'sell' | 'trade' | 'refund'
export type Direction = 'in' | 'out'
export type Role = 'owner' | 'editor' | 'viewer'

export const DISC_TYPES: readonly DiscType[] = ['putter', 'midrange', 'fairway', 'distance', 'other']
export const CONDITIONS: readonly Condition[] = ['new', 'like_new', 'good', 'fair', 'beat_in', 'ruined']
export const DISC_STATUSES: readonly DiscStatus[] = ['owned', 'listed', 'sold', 'traded', 'gifted', 'lost']

/** Columns every synced household table has. */
export interface BaseRow {
  id: Uuid
  household_id: Uuid
  created_at: IsoTimestamp
  updated_at: IsoTimestamp
  deleted_at: IsoTimestamp | null
  version: number
}

export interface Location extends BaseRow {
  name: string
  kind: LocationKind
  sort_order: number
  notes: string | null
}

export interface Platform extends BaseRow {
  name: string
  fee_bps: number // 1325 = 13.25%
  fee_fixed_cents: Cents
  is_active: boolean
  sort_order: number
  notes: string | null
}

export interface MoldCatalogEntry extends Omit<BaseRow, 'household_id'> {
  household_id: Uuid | null // null = global catalog row
  manufacturer: string
  mold: string
  type: DiscType
  speed: number | null
  glide: number | null
  turn: number | null
  fade: number | null
}

export interface Disc extends BaseRow {
  manufacturer: string | null
  mold: string | null
  plastic: string | null
  weight_g: number | null
  color: string | null
  color_hex: string | null
  stamp: string | null
  notes: string | null
  type: DiscType | null

  speed: number | null
  glide: number | null
  turn: number | null
  fade: number | null
  personal_speed: number | null
  personal_glide: number | null
  personal_turn: number | null
  personal_fade: number | null

  condition: Condition | null
  condition_acquired: Condition | null
  condition_updated_at: IsoTimestamp | null
  wear_notes: string | null

  intent: Intent
  status: DiscStatus
  location_id: Uuid | null
  last_verified_at: IsoTimestamp | null

  photo_paths: string[]
  tags: string[]
  is_special: boolean
  special_notes: string | null
  is_draft: boolean

  list_price_cents: Cents | null
  listed_at: IsoTimestamp | null
  listing_url: string | null
  listing_platform_id: Uuid | null

  estimated_value_cents: Cents | null

  acquired_on: IsoDate | null
  acquired_source_type: SourceType | null
  acquired_source_name: string | null
  acquired_new: boolean | null
  previous_owner: string | null
  acquisition_notes: string | null
}

export interface DiscConditionLog extends BaseRow {
  disc_id: Uuid
  logged_on: IsoDate
  condition: Condition | null
  wear_notes: string | null
  flight_change_notes: string | null
}

export interface Bag extends BaseRow {
  name: string
  max_slots: number
  is_active: boolean
  notes: string | null
}

export interface BagSlot extends BaseRow {
  bag_id: Uuid
  disc_id: Uuid
  position: number
}

export interface Transaction extends BaseRow {
  occurred_on: IsoDate
  type: TransactionType
  amount_cents: Cents
  fees_cents: Cents
  shipping_paid_cents: Cents
  shipping_collected_cents: Cents
  tax_cents: Cents
  other_costs_cents: Cents
  /** Refunds only: selling fees the platform credited back. */
  fees_refunded_cents: Cents
  platform_id: Uuid | null
  counterparty: string | null
  notes: string | null
  reverses_transaction_id: Uuid | null
  created_by: Uuid | null
}

export interface TransactionDisc extends BaseRow {
  transaction_id: Uuid
  disc_id: Uuid
  direction: Direction
  allocated_cents: Cents
}

export interface WishlistItem extends BaseRow {
  manufacturer: string | null
  mold: string | null
  plastic: string | null
  target_price_cents: Cents | null
  priority: 'hunting' | 'someday'
  status: 'wanted' | 'acquired' | 'dropped'
  acquired_disc_id: Uuid | null
  acquired_transaction_id: Uuid | null
  notes: string | null
}

export interface InventoryAudit extends BaseRow {
  location_id: Uuid | null
  bag_id: Uuid | null
  started_at: IsoTimestamp
  completed_at: IsoTimestamp | null
  notes: string | null
}

export interface InventoryAuditItem extends BaseRow {
  audit_id: Uuid
  disc_id: Uuid
  result: 'pending' | 'verified' | 'missing' | 'misplaced'
  found_location_id: Uuid | null
}

export interface SavedView extends BaseRow {
  name: string
  scope: string
  filters: Record<string, unknown>
  sort_order: number
}

export interface HouseholdSettings {
  household_id: Uuid
  stale_listing_days: number
  bag_default_slots: number
  summary_card_name: string
  welcome_note: string | null
  last_backup_at: IsoTimestamp | null
  extra: Record<string, unknown>
  created_at: IsoTimestamp
  updated_at: IsoTimestamp
  version: number
}

export interface HouseholdMember {
  household_id: Uuid
  user_id: Uuid
  role: Role
  display_name: string | null
}

/** Every table the storage adapter can list/get/upsert/delete. */
export interface TableRows {
  locations: Location
  platforms: Platform
  mold_catalog: MoldCatalogEntry
  discs: Disc
  disc_condition_log: DiscConditionLog
  bags: Bag
  bag_slots: BagSlot
  transactions: Transaction
  transaction_discs: TransactionDisc
  wishlist_items: WishlistItem
  inventory_audits: InventoryAudit
  inventory_audit_items: InventoryAuditItem
  saved_views: SavedView
}
export type TableName = keyof TableRows
export type RowOf<T extends TableName> = TableRows[T]

/** What callers pass to upsert: a complete row minus server-managed fields. */
export type Draft<T extends TableName> = Omit<
  RowOf<T>,
  'household_id' | 'created_at' | 'updated_at' | 'deleted_at' | 'version'
> &
  Partial<Pick<BaseRow, 'created_at' | 'deleted_at'>>

/**
 * Tables in foreign-key order. Import writes in this order, so a parent row
 * always exists before its children.
 */
export const TABLE_ORDER: readonly TableName[] = [
  'locations',
  'platforms',
  'mold_catalog',
  'discs',
  'disc_condition_log',
  'bags',
  'bag_slots',
  'transactions',
  'transaction_discs',
  'wishlist_items',
  'inventory_audits',
  'inventory_audit_items',
  'saved_views',
]
