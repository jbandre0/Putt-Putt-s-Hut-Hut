// Supabase adapter. Uses only the anon key plus the signed-in user's session;
// Row Level Security decides what this user may read and write.
import type { SupabaseClient } from '@supabase/supabase-js'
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
import { deleteCachedPhotos, getCachedPhoto, putCachedPhoto, savedPhotoPaths } from './photoCache'

export const PHOTO_BUCKET = 'pphh-disc-photos'

/**
 * The Supabase project is shared with other apps, so every table there is
 * prefixed. Inside the app tables keep their short names.
 */
export const dbTable = (name: string) => `pphh_${name}`
const PAGE = 1000 // PostgREST default max rows per request
const WRITE_CHUNK = 250
const SIGNED_URL_SECONDS = 60 * 60
const SIGN_CHUNK = 100
const DOWNLOADS_AT_ONCE = 4

// Server-managed columns are never sent from the client.
function stripServerFields<T extends object>(row: T): T {
  const { version: _v, updated_at: _u, ...rest } = row as Record<string, unknown>
  void _v
  void _u
  return rest as T
}

function fail(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export class SupabaseAdapter implements DataAdapter {
  readonly kind = 'supabase' as const
  readonly photos: PhotoStore
  private signed = new Map<string, { url: string; expires: number }>()
  /** Saved pictures shown as local blob links, so no network is involved. */
  private local = new Map<string, string>()

  private showLocal(path: string, blob: Blob): string {
    const url = URL.createObjectURL(blob)
    this.local.set(path, url)
    return url
  }

  constructor(
    private sb: SupabaseClient,
    readonly householdId: Uuid,
  ) {
    this.photos = {
      upload: async (path, blob) => {
        const { error } = await this.sb.storage
          .from(PHOTO_BUCKET)
          .upload(path, blob, { contentType: blob.type || 'image/webp', upsert: true, cacheControl: '31536000' })
        fail(error, 'Photo upload failed')
        // A photo just taken is available offline right away
        await putCachedPhoto(path, blob).catch(() => undefined)
      },
      url: async (path) => {
        const shown = this.local.get(path)
        if (shown) return shown
        const saved = await getCachedPhoto(path).catch(() => undefined)
        if (saved) return this.showLocal(path, saved)

        const hit = this.signed.get(path)
        let signedUrl = hit && hit.expires > Date.now() + 60_000 ? hit.url : null
        if (!signedUrl) {
          const { data, error } = await this.sb.storage.from(PHOTO_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
          fail(error, 'Could not load photo')
          signedUrl = data!.signedUrl
          this.signed.set(path, { url: signedUrl, expires: Date.now() + SIGNED_URL_SECONDS * 1000 })
        }
        // Keep a copy for offline. If the download is refused for any reason,
        // fall back to the link itself, which works exactly as before online.
        try {
          const res = await fetch(signedUrl)
          if (res.ok) {
            const blob = await res.blob()
            await putCachedPhoto(path, blob).catch(() => undefined)
            return this.showLocal(path, blob)
          }
        } catch {
          // fall through
        }
        return signedUrl
      },
      countSaved: async (paths) => (await savedPhotoPaths(paths)).size,
      keepForOffline: async (paths, signal) => {
        const saved = await savedPhotoPaths(paths)
        const wanted = paths.filter((p) => !saved.has(p))
        for (let i = 0; i < wanted.length && !signal?.aborted; i += SIGN_CHUNK) {
          // One request signs a whole batch of links
          const { data, error } = await this.sb.storage.from(PHOTO_BUCKET).createSignedUrls(wanted.slice(i, i + SIGN_CHUNK), SIGNED_URL_SECONDS)
          fail(error, 'Could not load photos')
          const queue = (data ?? []).filter((d) => d.path && d.signedUrl)
          const worker = async () => {
            for (let d = queue.shift(); d && !signal?.aborted; d = queue.shift()) {
              try {
                const res = await fetch(d.signedUrl!, { signal })
                if (!res.ok) continue
                const blob = await res.blob()
                if (!signal?.aborted) await putCachedPhoto(d.path!, blob)
              } catch {
                // this one is picked up next time
              }
            }
          }
          await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, worker))
        }
      },
      remove: async (paths) => {
        if (paths.length === 0) return
        const { error } = await this.sb.storage.from(PHOTO_BUCKET).remove(paths)
        fail(error, 'Photo delete failed')
        await deleteCachedPhotos(paths).catch(() => undefined)
        for (const p of paths) {
          const u = this.local.get(p)
          if (u) URL.revokeObjectURL(u)
          this.local.delete(p)
          this.signed.delete(p)
        }
      },
    }
  }

  async list<T extends TableName>(table: T, opts?: { includeDeleted?: boolean }): Promise<RowOf<T>[]> {
    const out: RowOf<T>[] = []
    for (let from = 0; ; from += PAGE) {
      let q = this.sb.from(dbTable(table)).select('*').eq('household_id', this.householdId)
      if (!opts?.includeDeleted) q = q.is('deleted_at', null)
      const { data, error } = await q.order('id').range(from, from + PAGE - 1)
      fail(error, `Loading ${table} failed`)
      out.push(...((data ?? []) as RowOf<T>[]))
      if (!data || data.length < PAGE) break
    }
    return out
  }

  async get<T extends TableName>(table: T, id: Uuid): Promise<RowOf<T> | null> {
    const { data, error } = await this.sb.from(dbTable(table)).select('*').eq('id', id).maybeSingle()
    fail(error, `Loading ${table} failed`)
    return (data as RowOf<T> | null) ?? null
  }

  async upsert<T extends TableName>(table: T, rows: Draft<T> | Draft<T>[]): Promise<RowOf<T>[]> {
    const all = asArray(rows).map((r) => stripServerFields({ ...r, household_id: this.householdId }))
    const out: RowOf<T>[] = []
    for (let i = 0; i < all.length; i += WRITE_CHUNK) {
      const { data, error } = await this.sb.from(dbTable(table))
        .upsert(all.slice(i, i + WRITE_CHUNK), { onConflict: 'id' })
        .select('*')
      fail(error, `Saving ${table} failed`)
      out.push(...((data ?? []) as RowOf<T>[]))
    }
    return out
  }

  async update<T extends TableName>(table: T, id: Uuid, patch: Partial<Draft<T>>): Promise<RowOf<T>> {
    const body = stripServerFields({ ...patch }) as Record<string, unknown>
    delete body.id
    delete body.household_id
    const { data, error } = await this.sb.from(dbTable(table)).update(body).eq('id', id).select('*').single()
    fail(error, `Saving ${table} failed`)
    return data as RowOf<T>
  }

  private async setDeleted(table: TableName, ids: Uuid | Uuid[], value: string | null): Promise<void> {
    const list = asArray(ids)
    for (let i = 0; i < list.length; i += WRITE_CHUNK) {
      const { error } = await this.sb.from(dbTable(table))
        .update({ deleted_at: value })
        .in('id', list.slice(i, i + WRITE_CHUNK))
      fail(error, value ? 'Delete failed' : 'Restore failed')
    }
  }

  delete(table: TableName, ids: Uuid | Uuid[]): Promise<void> {
    return this.setDeleted(table, ids, new Date().toISOString())
  }

  restore(table: TableName, ids: Uuid | Uuid[]): Promise<void> {
    return this.setDeleted(table, ids, null)
  }

  async getSettings(): Promise<HouseholdSettings> {
    const { data, error } = await this.sb
      .from(dbTable('household_settings'))
      .select('*')
      .eq('household_id', this.householdId)
      .single()
    fail(error, 'Loading settings failed')
    return data as HouseholdSettings
  }

  async updateSettings(patch: Partial<Omit<HouseholdSettings, 'household_id'>>): Promise<HouseholdSettings> {
    const body = stripServerFields({ ...patch }) as Record<string, unknown>
    delete body.household_id
    delete body.created_at
    const { data, error } = await this.sb
      .from(dbTable('household_settings'))
      .update(body)
      .eq('household_id', this.householdId)
      .select('*')
      .single()
    fail(error, 'Saving settings failed')
    return data as HouseholdSettings
  }

  async listMembers(): Promise<HouseholdMember[]> {
    const { data, error } = await this.sb
      .from(dbTable('household_members'))
      .select('household_id, user_id, role, display_name')
      .eq('household_id', this.householdId)
    fail(error, 'Loading members failed')
    return (data ?? []) as HouseholdMember[]
  }

  async history(table: TableName, id: Uuid): Promise<HistoryEntry[]> {
    const { data, error } = await this.sb
      .from(dbTable('audit_log'))
      .select('at, action, actor, before, after')
      .eq('household_id', this.householdId)
      .eq('table_name', dbTable(table))
      .eq('row_id', id)
      .order('at', { ascending: false })
      .limit(50)
    fail(error, 'Loading history failed')
    return (data ?? []) as HistoryEntry[]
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
    for (const step of planImport(bundle, this.householdId)) {
      const existing = await this.list(step.table, { includeDeleted: true })
      const existingIds = new Set(existing.map((r) => r.id))
      for (const r of step.rows) {
        if (existingIds.has(r.id)) report.updated++
        else report.inserted++
      }
      if (step.rows.length) await this.upsert(step.table, step.rows as never)
      if (opts.mode === 'replace') {
        const incoming = new Set(step.rows.map((r) => r.id))
        const stale = existing.filter((r) => !incoming.has(r.id) && r.deleted_at == null).map((r) => r.id)
        if (stale.length) await this.delete(step.table, stale)
        report.softDeleted += stale.length
      }
      report.byTable[step.table] = step.rows.length
    }
    if (bundle.settings) {
      const { household_id: _h, created_at: _c, ...rest } = bundle.settings
      void _h
      void _c
      await this.updateSettings(rest)
    }
    return report
  }
}
