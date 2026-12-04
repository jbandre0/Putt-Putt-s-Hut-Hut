// Photos viewed on this phone are kept on it, so they still show with no
// signal. Photo files never change (every upload gets a new unique path), so
// a saved copy is always right. Stored in IndexedDB as the picture itself,
// because the private links that load photos expire after an hour and cannot
// be saved.
import { openDB } from 'idb'

const db = () =>
  openDB('pphh-photos', 1, {
    upgrade(d) {
      d.createObjectStore('blobs')
    },
  })

export async function getCachedPhoto(path: string): Promise<Blob | undefined> {
  return (await (await db()).get('blobs', path)) as Blob | undefined
}

export async function putCachedPhoto(path: string, blob: Blob): Promise<void> {
  await (await db()).put('blobs', blob, path)
}

/** Which of these paths already have a saved copy (without reading the pictures). */
export async function savedPhotoPaths(paths: string[]): Promise<Set<string>> {
  const keys = new Set((await (await db()).getAllKeys('blobs')) as string[])
  return new Set(paths.filter((p) => keys.has(p)))
}

export async function deleteCachedPhotos(paths: string[]): Promise<void> {
  const d = await db()
  for (const p of paths) await d.delete('blobs', p)
}

/** On sign out, so the next person on this phone starts clean. */
export async function clearPhotoCache(): Promise<void> {
  await (await db()).clear('blobs')
}
