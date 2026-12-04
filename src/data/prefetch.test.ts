import 'fake-indexeddb/auto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { dehydrate } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { draft } from '../domain/defaults'
import { TABLE_ORDER } from '../domain/types'
import type { DataAdapter } from './adapter'
import { shouldPersist } from './offline'
import { clearPhotoCache, getCachedPhoto, putCachedPhoto } from './photoCache'
import { cancelOfflineLoad, loadForOffline, offlineStatus, startOfflineLoad } from './prefetch'
import { createAppQueryClient } from './queryClient'
import { SupabaseAdapter } from './supabaseAdapter'

const DISC = { ...draft('discs', { id: 'd1', photo_paths: ['h/d1/a.webp', 'h/d1/b.webp'] }) }

function fakeAdapter(opts: { fail?: string; discs?: unknown[] } = {}) {
  const asked: string[] = []
  const kept: string[][] = []
  const adapter = {
    householdId: 'h',
    list: async (t: string) => {
      asked.push(t)
      if (t === opts.fail) throw new Error('Failed to fetch')
      return t === 'discs' ? (opts.discs ?? [DISC]) : []
    },
    getSettings: async () => ({ household_id: 'h' }),
    listMembers: async () => [],
    photos: {
      keepForOffline: async (p: string[]) => void kept.push(p),
      countSaved: async () => 0,
    },
  } as unknown as DataAdapter
  return { adapter, asked, kept }
}

const saved = (qc: ReturnType<typeof createAppQueryClient>) =>
  dehydrate(qc, { shouldDehydrateQuery: shouldPersist }).queries.map((q) => (q.queryKey[0] === 'rows' ? q.queryKey[2] : q.queryKey[0]))

describe('loading everything for offline', () => {
  it('puts every table, settings and members in the saved copy', async () => {
    const qc = createAppQueryClient()
    const { adapter, kept } = fakeAdapter()
    await loadForOffline(qc, adapter)
    expect(saved(qc).sort()).toEqual([...TABLE_ORDER, 'members', 'settings'].sort())
    expect(kept).toEqual([['h/d1/a.thumb.webp', 'h/d1/b.thumb.webp']])
    expect((await offlineStatus(qc, adapter)).dataComplete).toBe(true)
  })

  it('carries on when one table fails, and says the copy is incomplete', async () => {
    const qc = createAppQueryClient()
    const { adapter, kept } = fakeAdapter({ fail: 'bags' })
    await loadForOffline(qc, adapter)
    expect(saved(qc)).toHaveLength(TABLE_ORDER.length + 1)
    expect(saved(qc)).not.toContain('bags')
    expect(kept).toHaveLength(1)
    expect(await offlineStatus(qc, adapter)).toMatchObject({ dataComplete: false, updatedAt: null })
  }, 10_000)

  it('does not download fresh data again', async () => {
    const qc = createAppQueryClient()
    const { adapter, asked } = fakeAdapter()
    await loadForOffline(qc, adapter)
    await loadForOffline(qc, adapter)
    expect(asked).toHaveLength(TABLE_ORDER.length)
  })

  it('stops on sign out without fetching photos', async () => {
    const qc = createAppQueryClient()
    const { adapter, kept } = fakeAdapter()
    const run = startOfflineLoad(qc, adapter)
    cancelOfflineLoad()
    await run
    expect(kept).toEqual([])
  })
})

describe('Supabase photo store downloads thumbnails ahead of time', () => {
  beforeEach(() => clearPhotoCache())
  afterEach(() => vi.unstubAllGlobals())

  function storage() {
    const signed: string[][] = []
    const client = {
      storage: {
        from: () => ({
          createSignedUrls: async (paths: string[]) => {
            signed.push(paths)
            return { data: paths.map((path) => ({ path, signedUrl: `https://files.example/${path}`, error: null })), error: null }
          },
        }),
      },
    } as unknown as SupabaseClient
    return { photos: new SupabaseAdapter(client, 'h').photos, signed }
  }

  it('fetches only what is missing, in batches', async () => {
    const fetched = vi.fn(async () => new Response('pic'))
    vi.stubGlobal('fetch', fetched)
    const paths = Array.from({ length: 150 }, (_, i) => `h/d/${i}.thumb.webp`)
    await putCachedPhoto(paths[0]!, new Blob(['already']))
    const { photos, signed } = storage()
    await photos.keepForOffline!(paths)
    expect(signed.map((s) => s.length)).toEqual([100, 49])
    expect(fetched).toHaveBeenCalledTimes(149)
    expect(await photos.countSaved!(paths)).toBe(150)
    await photos.keepForOffline!(paths)
    expect(signed).toHaveLength(2)
  })

  it('skips a refused download and gets it next time', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response('x', { status: url.endsWith('bad') ? 404 : 200 })))
    const { photos } = storage()
    await photos.keepForOffline!(['bad', 'good'])
    expect(await getCachedPhoto('bad')).toBeUndefined()
    expect(await photos.countSaved!(['bad', 'good'])).toBe(1)
  })
})
