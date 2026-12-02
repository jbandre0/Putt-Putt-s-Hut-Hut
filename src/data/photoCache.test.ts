import 'fake-indexeddb/auto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPhotoCache, deleteCachedPhotos, getCachedPhoto, putCachedPhoto } from './photoCache'
import { SupabaseAdapter } from './supabaseAdapter'

const PATH = 'household/disc/photo.webp'
const bytes = (blob: Blob) => blob.arrayBuffer().then((b) => new TextDecoder().decode(b))

/** The bit of Supabase storage the photo store talks to. */
function fakeClient(opts: { signFails?: boolean } = {}) {
  const calls = { sign: 0, upload: 0, remove: 0 }
  const client = {
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) => {
          calls.sign++
          if (opts.signFails) return { data: null, error: { message: 'Failed to fetch' } }
          return { data: { signedUrl: `https://files.example/${path}?token=abc` }, error: null }
        },
        upload: async () => {
          calls.upload++
          return { error: null }
        },
        remove: async () => {
          calls.remove++
          return { error: null }
        },
      }),
    },
  } as unknown as SupabaseClient
  return { client, calls }
}

beforeEach(async () => {
  await clearPhotoCache()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('photo cache storage', () => {
  it('saves, reads, deletes and clears pictures', async () => {
    await putCachedPhoto(PATH, new Blob(['picture-bytes'], { type: 'image/webp' }))
    expect(await bytes((await getCachedPhoto(PATH))!)).toBe('picture-bytes')
    await putCachedPhoto('other', new Blob(['x']))
    await deleteCachedPhotos([PATH])
    expect(await getCachedPhoto(PATH)).toBeUndefined()
    await clearPhotoCache()
    expect(await getCachedPhoto('other')).toBeUndefined()
  })
})

describe('Supabase photo store keeps photos for offline', () => {
  it('downloads a photo once, then shows it with no network at all', async () => {
    const online = vi.fn(async () => new Response('real-picture', { status: 200 }))
    vi.stubGlobal('fetch', online)
    const first = fakeClient()
    const a = new SupabaseAdapter(first.client, 'h')
    const url = await a.photos.url(PATH)
    expect(url.startsWith('blob:')).toBe(true)
    expect(online).toHaveBeenCalledTimes(1)

    // The app is closed and reopened with no signal: new adapter, dead network
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('fetch', offline)
    const second = fakeClient({ signFails: true })
    const b = new SupabaseAdapter(second.client, 'h')
    const urlOffline = await b.photos.url(PATH)
    expect(urlOffline.startsWith('blob:')).toBe(true)
    expect(second.calls.sign).toBe(0) // never even asked for a link
    expect(offline).not.toHaveBeenCalled()
    expect(await bytes((await getCachedPhoto(PATH))!)).toBe('real-picture')
  })

  it('shows a photo again in the same session without asking twice', async () => {
    const f = vi.fn(async () => new Response('p', { status: 200 }))
    vi.stubGlobal('fetch', f)
    const { client, calls } = fakeClient()
    const a = new SupabaseAdapter(client, 'h')
    const u1 = await a.photos.url(PATH)
    const u2 = await a.photos.url(PATH)
    expect(u2).toBe(u1)
    expect(calls.sign).toBe(1)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('falls back to the plain link if the download is refused, as before', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 403 })))
    const { client } = fakeClient()
    const url = await new SupabaseAdapter(client, 'h').photos.url(PATH)
    expect(url).toBe(`https://files.example/${PATH}?token=abc`)
    expect(await getCachedPhoto(PATH)).toBeUndefined()
  })

  it('has nothing to show offline for a photo it never saw', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }))
    const { client } = fakeClient({ signFails: true })
    await expect(new SupabaseAdapter(client, 'h').photos.url('never-seen.webp')).rejects.toThrow(/Could not load photo/)
  })

  it('a photo just uploaded is available offline right away', async () => {
    const { client, calls } = fakeClient()
    await new SupabaseAdapter(client, 'h').photos.upload(PATH, new Blob(['fresh'], { type: 'image/webp' }))
    expect(calls.upload).toBe(1)
    expect(await bytes((await getCachedPhoto(PATH))!)).toBe('fresh')
  })

  it('deleting a photo removes the saved copy too', async () => {
    await putCachedPhoto(PATH, new Blob(['gone-soon']))
    const { client, calls } = fakeClient()
    await new SupabaseAdapter(client, 'h').photos.remove([PATH])
    expect(calls.remove).toBe(1)
    expect(await getCachedPhoto(PATH)).toBeUndefined()
  })
})
