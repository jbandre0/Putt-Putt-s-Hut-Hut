// Write hooks. After a successful write they patch the cached list in place,
// so a 500-disc collection never reloads after an edit.
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { newId } from '../domain/defaults'
import type { Disc, Draft, RowOf, TableName, Uuid } from '../domain/types'
import { compressPhoto, thumbPath } from '../lib/images'
import { useReady } from './DataProvider'
import { keys } from './hooks'

function mergeIntoCache<T extends TableName>(qc: QueryClient, hid: string, table: T, rows: RowOf<T>[]) {
  qc.setQueryData<RowOf<T>[]>(keys.rows(hid, table), (old) => {
    if (!old) return old
    const byId = new Map(old.map((r) => [r.id, r]))
    for (const r of rows) {
      if (r.deleted_at) byId.delete(r.id)
      else byId.set(r.id, r)
    }
    return [...byId.values()]
  })
}

function removeFromCache(qc: QueryClient, hid: string, table: TableName, ids: Uuid[]) {
  const gone = new Set(ids)
  qc.setQueryData<RowOf<TableName>[]>(keys.rows(hid, table), (old) => old?.filter((r) => !gone.has(r.id)))
}

export function useUpsert<T extends TableName>(table: T) {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (rows: Draft<T> | Draft<T>[]) => adapter.upsert(table, rows),
    onSuccess: (rows) => mergeIntoCache(qc, adapter.householdId, table, rows),
  })
}

export function useUpdate<T extends TableName>(table: T) {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: Uuid; patch: Partial<Draft<T>> }) => adapter.update(table, id, patch),
    onSuccess: (row) => mergeIntoCache(qc, adapter.householdId, table, [row]),
  })
}

/** Soft delete. Resolves to an undo function that restores the rows. */
export function useSoftDelete(table: TableName) {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: Uuid[]) => {
      await adapter.delete(table, ids)
      return async () => {
        await adapter.restore(table, ids)
        await qc.invalidateQueries({ queryKey: keys.rows(adapter.householdId, table) })
      }
    },
    onSuccess: (_undo, ids) => removeFromCache(qc, adapter.householdId, table, ids),
  })
}

/** Compress and upload photos for a disc, then append them to photo_paths. */
export function useAddPhotos() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ disc, files, onProgress }: { disc: Disc; files: File[]; onProgress?: (done: number) => void }) => {
      const added: string[] = []
      for (const [i, file] of files.entries()) {
        const photo = await compressPhoto(file)
        const path = `${adapter.householdId}/${disc.id}/${newId()}.${photo.ext}`
        await adapter.photos.upload(path, photo.main)
        await adapter.photos.upload(thumbPath(path), photo.thumb)
        added.push(path)
        onProgress?.(i + 1)
      }
      const fresh = await adapter.get('discs', disc.id)
      return adapter.update('discs', disc.id, { photo_paths: [...(fresh?.photo_paths ?? disc.photo_paths), ...added] })
    },
    onSuccess: (row) => mergeIntoCache(qc, adapter.householdId, 'discs', [row]),
  })
}

export function useRemovePhoto() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ disc, path }: { disc: Disc; path: string }) => {
      const row = await adapter.update('discs', disc.id, { photo_paths: disc.photo_paths.filter((p) => p !== path) })
      // Files go only after the row no longer points at them.
      await adapter.photos.remove([path, thumbPath(path)]).catch(() => undefined)
      return row
    },
    onSuccess: (row) => mergeIntoCache(qc, adapter.householdId, 'discs', [row]),
  })
}

/** Move a photo to the front so it becomes the cover. */
export function useSetCoverPhoto() {
  const update = useUpdate('discs')
  return {
    ...update,
    mutate: (disc: Disc, path: string) =>
      update.mutate({ id: disc.id, patch: { photo_paths: [path, ...disc.photo_paths.filter((p) => p !== path)] } }),
  }
}
