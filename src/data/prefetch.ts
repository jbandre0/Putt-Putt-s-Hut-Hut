// Loads everything into the saved offline copy, so screens that were never
// opened still work with no signal. Data first (every table, settings and
// members), then the small version of every disc photo.
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { TABLE_ORDER, type Disc } from '../domain/types'
import { thumbPath } from '../lib/images'
import type { DataAdapter } from './adapter'
import { keys } from './hooks'

/** Data younger than this is not downloaded again. */
export const OFFLINE_FRESH_MS = 10 * 60 * 1000
const AT_ONCE = 4

interface OfflineQuery {
  name: string
  queryKey: QueryKey
  queryFn: () => Promise<unknown>
}

export function offlineQueries(adapter: DataAdapter): OfflineQuery[] {
  const hid = adapter.householdId
  return [
    ...TABLE_ORDER.map((t) => ({ name: t, queryKey: keys.rows(hid, t), queryFn: () => adapter.list(t) as Promise<unknown> })),
    { name: 'settings', queryKey: keys.settings(hid), queryFn: () => adapter.getSettings() },
    { name: 'members', queryKey: keys.members(hid), queryFn: () => adapter.listMembers() },
  ]
}

/** Thumbnail paths for every photo on every disc that has been loaded. */
export function thumbnailPaths(qc: QueryClient, householdId: string): string[] {
  const discs = qc.getQueryData<Disc[]>(keys.rows(householdId, 'discs')) ?? []
  return [...new Set(discs.flatMap((d) => d.photo_paths.map(thumbPath)))]
}

/**
 * Bring the offline copy up to date. One failure never stops the rest: a table
 * that cannot be loaded keeps whatever was saved before.
 */
export async function loadForOffline(qc: QueryClient, adapter: DataAdapter, signal?: AbortSignal): Promise<void> {
  const queue = offlineQueries(adapter)
  const worker = async () => {
    for (let q = queue.shift(); q && !signal?.aborted; q = queue.shift()) {
      await qc.fetchQuery({ queryKey: q.queryKey, queryFn: q.queryFn, staleTime: OFFLINE_FRESH_MS, retry: 1 }).catch(() => undefined)
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  if (signal?.aborted) return
  await adapter.photos.keepForOffline?.(thumbnailPaths(qc, adapter.householdId), signal).catch(() => undefined)
}

export interface OfflineStatus {
  /** True when every table, settings and members have been saved. */
  dataComplete: boolean
  /** When the oldest part of the data was last downloaded. */
  updatedAt: number | null
  photosSaved: number
  photosTotal: number
}

export async function offlineStatus(qc: QueryClient, adapter: DataAdapter): Promise<OfflineStatus> {
  const states = offlineQueries(adapter).map((q) => qc.getQueryState(q.queryKey))
  const dataComplete = states.every((s) => s?.data !== undefined)
  const updatedAt = dataComplete ? Math.min(...states.map((s) => s!.dataUpdatedAt)) : null
  const paths = thumbnailPaths(qc, adapter.householdId)
  const photosSaved = (await adapter.photos.countSaved?.(paths).catch(() => 0)) ?? 0
  return { dataComplete, updatedAt, photosSaved, photosTotal: paths.length }
}

// ------------------------------------------------------------- one run

let current: { stop: AbortController; done: Promise<void> } | null = null
let runsFinished = 0
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

/** Start a load unless one is already going. */
export function startOfflineLoad(qc: QueryClient, adapter: DataAdapter): Promise<void> {
  if (current) return current.done
  const stop = new AbortController()
  const run = { stop, done: Promise.resolve() }
  current = run
  run.done = loadForOffline(qc, adapter, stop.signal)
    .catch(() => undefined)
    .then(() => {
      if (current === run) current = null
      runsFinished++
      changed()
    })
  changed()
  return run.done
}

/** On sign out: nothing more may be saved to the phone. */
export function cancelOfflineLoad(): void {
  current?.stop.abort()
  current = null
  changed()
}

export const offlineLoadStore = {
  subscribe(cb: () => void) {
    listeners.add(cb)
    return () => void listeners.delete(cb)
  },
  /** Changes whenever a load starts or finishes. */
  snapshot: () => `${runsFinished}:${current ? 'running' : 'idle'}`,
}
