// On-device adapter backed by IndexedDB. Used when no Supabase project is
// configured (development, demos, tests) and later as the offline cache.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { newId } from '../domain/defaults'
import {
  TABLE_ORDER,
  type Draft,
  type HouseholdMember,
  type HouseholdSettings,
  type RowOf,
  type TableName,
  type Uuid,
} from '../domain/types'
import {
  asArray,
  EXPORT_FORMAT,
  EXPORT_SCHEMA_VERSION,
  type DataAdapter,
  type ExportBundle,
  type HistoryEntry,
  type ImportOptions,
  type ImportReport,
  type PhotoStore,
} from './adapter'
import { planImport } from './importPlan'

type Stores = { [T in TableName]: { key: string; value: RowOf<T> } }
interface LocalSchema extends DBSchema, Stores {
  meta: { key: string; value: unknown }
  photos: { key: string; value: Blob }
}

const DB_VERSION = 1

export async function openLocalDb(name = 'pphh-local'): Promise<IDBPDatabase<LocalSchema>> {
  return openDB<LocalSchema>(name, DB_VERSION, {
    upgrade(db) {
      for (const t of TABLE_ORDER) db.createObjectStore(t, { keyPath: 'id' })
      db.createObjectStore('meta')
      db.createObjectStore('photos')
    },
  })
}

function defaultSettings(householdId: Uuid): HouseholdSettings {
  const now = new Date().toISOString()
  return {
    household_id: householdId,
    stale_listing_days: 30,
    bag_default_slots: 20,
    summary_card_name: 'The Rundown',
    welcome_note: null,
    last_backup_at: null,
    extra: {},
    created_at: now,
    updated_at: now,
    version: 1,
  }
}

export class LocalAdapter implements DataAdapter {
  readonly kind = 'local' as const
  readonly photos: PhotoStore
  private objectUrls = new Map<string, string>()

  private constructor(
    private db: IDBPDatabase<LocalSchema>,
    readonly householdId: Uuid,
  ) {
    this.photos = {
      upload: async (path, blob) => {
        await this.db.put('photos', blob, path)
      },
      url: async (path) => {
        const cached = this.objectUrls.get(path)
        if (cached) return cached
        const blob = await this.db.get('photos', path)
        if (!blob) throw new Error(`Photo not found: ${path}`)
        const url = URL.createObjectURL(blob)
        this.objectUrls.set(path, url)
        return url
      },
      remove: async (paths) => {
        for (const p of paths) await this.db.delete('photos', p)
      },
    }
  }

  static async open(dbName?: string): Promise<LocalAdapter> {
    const db = await openLocalDb(dbName)
    let hid = (await db.get('meta', 'household_id')) as Uuid | undefined
    if (!hid) {
      hid = newId()
      await db.put('meta', hid, 'household_id')
      await db.put('meta', defaultSettings(hid), 'settings')
    }
    return new LocalAdapter(db, hid)
  }

  async list<T extends TableName>(table: T, opts?: { includeDeleted?: boolean }): Promise<RowOf<T>[]> {
    const all = (await this.db.getAll(table)) as RowOf<T>[]
    return opts?.includeDeleted ? all : all.filter((r) => r.deleted_at == null)
  }

  async get<T extends TableName>(table: T, id: Uuid): Promise<RowOf<T> | null> {
    return ((await this.db.get(table, id)) as RowOf<T> | undefined) ?? null
  }

  async upsert<T extends TableName>(table: T, rows: Draft<T> | Draft<T>[]): Promise<RowOf<T>[]> {
    const now = new Date().toISOString()
    const tx = this.db.transaction(table, 'readwrite')
    const store = tx.objectStore(table)
    const out: RowOf<T>[] = []
    for (const d of asArray(rows)) {
      const existing = (await store.get(d.id)) as RowOf<T> | undefined
      const row = {
        ...d,
        household_id: this.householdId,
        created_at: existing?.created_at ?? d.created_at ?? now,
        updated_at: now,
        deleted_at: d.deleted_at ?? null,
        version: existing ? existing.version + 1 : 1,
      } as RowOf<T>
      await store.put(row as never)
      out.push(row)
    }
    await tx.done
    return out
  }

  async update<T extends TableName>(table: T, id: Uuid, patch: Partial<Draft<T>>): Promise<RowOf<T>> {
    const tx = this.db.transaction(table, 'readwrite')
    const existing = (await tx.store.get(id)) as RowOf<T> | undefined
    if (!existing) throw new Error(`${table} ${id} not found`)
    const row = {
      ...existing,
      ...patch,
      id,
      household_id: existing.household_id,
      updated_at: new Date().toISOString(),
      version: existing.version + 1,
    } as RowOf<T>
    await tx.store.put(row as never)
    await tx.done
    return row
  }

  private async setDeleted(table: TableName, ids: Uuid | Uuid[], value: string | null): Promise<void> {
    const tx = this.db.transaction(table, 'readwrite')
    const now = new Date().toISOString()
    for (const id of asArray(ids)) {
      const existing = await tx.store.get(id)
      if (!existing) continue
      await tx.store.put({ ...existing, deleted_at: value, updated_at: now, version: existing.version + 1 } as never)
    }
    await tx.done
  }

  delete(table: TableName, ids: Uuid | Uuid[]): Promise<void> {
    return this.setDeleted(table, ids, new Date().toISOString())
  }

  restore(table: TableName, ids: Uuid | Uuid[]): Promise<void> {
    return this.setDeleted(table, ids, null)
  }

  async getSettings(): Promise<HouseholdSettings> {
    return ((await this.db.get('meta', 'settings')) as HouseholdSettings | undefined) ?? defaultSettings(this.householdId)
  }

  async updateSettings(patch: Partial<Omit<HouseholdSettings, 'household_id'>>): Promise<HouseholdSettings> {
    const cur = await this.getSettings()
    const next: HouseholdSettings = {
      ...cur,
      ...patch,
      household_id: this.householdId,
      updated_at: new Date().toISOString(),
      version: cur.version + 1,
    }
    await this.db.put('meta', next, 'settings')
    return next
  }

  async listMembers(): Promise<HouseholdMember[]> {
    return [{ household_id: this.householdId, user_id: 'local', role: 'owner', display_name: 'This device' }]
  }

  async history(): Promise<HistoryEntry[]> {
    return []
  }

  async exportAll(): Promise<ExportBundle> {
    const tables = {} as ExportBundle['tables']
    for (const t of TABLE_ORDER) {
      ;(tables as Record<string, unknown>)[t] = await this.list(t, { includeDeleted: true })
    }
    return {
      format: EXPORT_FORMAT,
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      sourceHouseholdId: this.householdId,
      settings: await this.getSettings(),
      tables,
    }
  }

  async importAll(bundle: ExportBundle, opts: ImportOptions): Promise<ImportReport> {
    const report: ImportReport = { inserted: 0, updated: 0, softDeleted: 0, byTable: {} }
    const now = new Date().toISOString()
    for (const step of planImport(bundle, this.householdId)) {
      const tx = this.db.transaction(step.table, 'readwrite')
      const incoming = new Set<string>()
      for (const row of step.rows) {
        incoming.add(row.id)
        const existing = await tx.store.get(row.id)
        if (existing) report.updated++
        else report.inserted++
        await tx.store.put(row as never)
      }
      if (opts.mode === 'replace') {
        for (const existing of await tx.store.getAll()) {
          if (!incoming.has(existing.id) && existing.deleted_at == null) {
            await tx.store.put({ ...existing, deleted_at: now, updated_at: now, version: existing.version + 1 } as never)
            report.softDeleted++
          }
        }
      }
      await tx.done
      report.byTable[step.table] = step.rows.length
    }
    if (bundle.settings) {
      const { household_id: _ignored, ...rest } = bundle.settings
      void _ignored
      await this.updateSettings(rest)
    }
    return report
  }

  /** Test helper: wipe everything on this device. */
  async destroy(): Promise<void> {
    const name = this.db.name
    this.db.close()
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(name)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
      req.onblocked = () => resolve()
    })
  }
}
