// The one door to data. Components and hooks talk to a DataAdapter, never to
// Supabase or IndexedDB directly, so the backend can be swapped and an
// offline cache can sit in front of it later.
import type {
  Draft,
  HouseholdMember,
  HouseholdSettings,
  RowOf,
  Role,
  TableName,
  TableRows,
  Uuid,
} from '../domain/types'

export const EXPORT_FORMAT = 'putt-putts-hut-hut' as const
export const EXPORT_SCHEMA_VERSION = 1

export interface ExportBundle {
  format: typeof EXPORT_FORMAT
  schemaVersion: number
  exportedAt: string
  sourceHouseholdId: Uuid
  settings: HouseholdSettings | null
  /** Every row, including soft-deleted ones, so history survives a restore. */
  tables: { [T in TableName]: RowOf<T>[] }
}

export interface ImportReport {
  inserted: number
  updated: number
  softDeleted: number
  byTable: Partial<Record<TableName, number>>
}

export interface ImportOptions {
  /**
   * merge: upsert every row from the bundle, leave other rows alone.
   * replace: also soft-delete rows that are not in the bundle.
   */
  mode: 'merge' | 'replace'
}

export interface PhotoStore {
  upload(path: string, blob: Blob): Promise<void>
  /** A URL the browser can display. Signed and short-lived for Supabase. */
  url(path: string): Promise<string>
  remove(paths: string[]): Promise<void>
  /** Download any of these not yet on this phone. Only needed when photos live elsewhere. */
  keepForOffline?(paths: string[], signal?: AbortSignal): Promise<void>
  /** How many of these are on this phone. */
  countSaved?(paths: string[]): Promise<number>
}

export interface HistoryEntry {
  at: string
  action: 'insert' | 'update' | 'soft_delete' | 'restore' | 'delete'
  actor: Uuid | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

export interface Session {
  userId: Uuid
  email: string | null
  householdId: Uuid
  role: Role
  displayName: string | null
}

export interface DataAdapter {
  readonly kind: 'local' | 'supabase'
  readonly householdId: Uuid

  /** Rows for the household. Soft-deleted rows are excluded unless asked. */
  list<T extends TableName>(table: T, opts?: { includeDeleted?: boolean }): Promise<RowOf<T>[]>
  get<T extends TableName>(table: T, id: Uuid): Promise<RowOf<T> | null>
  /**
   * Insert or REPLACE whole rows by id. Pass complete drafts (see
   * domain/defaults.ts draft()). For a partial change use update().
   */
  upsert<T extends TableName>(table: T, rows: Draft<T> | Draft<T>[]): Promise<RowOf<T>[]>
  /** Change some fields of one row. */
  update<T extends TableName>(table: T, id: Uuid, patch: Partial<Draft<T>>): Promise<RowOf<T>>
  /** Soft delete (sets deleted_at). Nothing is ever hard deleted. */
  delete(table: TableName, ids: Uuid | Uuid[]): Promise<void>
  /** Undo a soft delete. */
  restore(table: TableName, ids: Uuid | Uuid[]): Promise<void>

  getSettings(): Promise<HouseholdSettings>
  updateSettings(patch: Partial<Omit<HouseholdSettings, 'household_id'>>): Promise<HouseholdSettings>
  listMembers(): Promise<HouseholdMember[]>

  /** Change history for one row, newest first. Empty in on-device mode. */
  history(table: TableName, id: Uuid): Promise<HistoryEntry[]>

  exportAll(): Promise<ExportBundle>
  importAll(bundle: ExportBundle, opts: ImportOptions): Promise<ImportReport>

  photos: PhotoStore
}

export type AnyRow = TableRows[TableName]

export function asArray<T>(v: T | T[]): T[] {
  return Array.isArray(v) ? v : [v]
}

export function validateBundle(raw: unknown): ExportBundle {
  const b = raw as Partial<ExportBundle> | null
  if (!b || typeof b !== 'object' || b.format !== EXPORT_FORMAT) {
    throw new Error("This file isn't a Putt Putt's Hut Hut export.")
  }
  if (typeof b.schemaVersion !== 'number' || b.schemaVersion > EXPORT_SCHEMA_VERSION) {
    throw new Error('This export is from a newer version of the app. Update the app first.')
  }
  if (!b.tables || typeof b.tables !== 'object') {
    throw new Error('The export file is missing its data.')
  }
  return b as ExportBundle
}
