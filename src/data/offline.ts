// Offline reading. The React Query cache (every table the app has loaded) is
// saved to IndexedDB, so with no signal the app still shows the last data it
// saw. Writes are paused while offline (useCanWrite returns false); queued
// offline editing is a later feature.
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import type { Query } from '@tanstack/react-query'
import { openDB } from 'idb'
import { useSyncExternalStore } from 'react'

const dbPromise = () =>
  openDB('pphh-cache', 1, {
    upgrade(db) {
      db.createObjectStore('kv')
    },
  })

const idbStorage = {
  getItem: async (key: string) => ((await (await dbPromise()).get('kv', key)) as string | undefined) ?? null,
  setItem: async (key: string, value: string) => {
    await (await dbPromise()).put('kv', value, key)
  },
  removeItem: async (key: string) => {
    await (await dbPromise()).delete('kv', key)
  },
}

export const persister = createAsyncStoragePersister({ storage: idbStorage, key: 'pphh-query-cache', throttleTime: 2000 })

/** Only table data and settings are worth keeping; photo URLs expire. */
export function shouldPersist(q: Query): boolean {
  const k = q.queryKey[0]
  // Judge by whether there is data, not by status: a refresh that fails (weak
  // signal) marks the query as errored while it still holds the last good
  // data, and that must stay in the saved copy.
  return q.state.data !== undefined && (k === 'rows' || k === 'settings' || k === 'members')
}

export const CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000

/** Clear the saved cache (on sign out, so the next person starts clean). */
export async function clearPersistedCache(): Promise<void> {
  await idbStorage.removeItem('pphh-query-cache')
}

// ---------------------------------------------------------------- online

function subscribe(cb: () => void) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true)
}

// ----------------------------------------------------- remembered session

const SESSION_KEY = 'pphh.session'

export interface RememberedMembership {
  userId: string
  householdId: string
  role: 'owner' | 'editor' | 'viewer'
  displayName: string | null
}

export function rememberMembership(m: RememberedMembership): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(m))
  } catch {
    // ignore
  }
}

export function recallMembership(userId: string): RememberedMembership | null {
  try {
    const m = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as RememberedMembership | null
    return m && m.userId === userId ? m : null
  } catch {
    return null
  }
}

export function forgetMembership(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // ignore
  }
}

// ------------------------------------------------ session when offline

/**
 * The sign-in library treats an expired session as "signed out" when it cannot
 * refresh it, which is exactly what happens opening the app with no signal an
 * hour or more after last use. This reads who was signed in from what the
 * library saved, so the saved data can still be shown. It only identifies the
 * person; every request still needs a valid session once back online, and the
 * library refreshes it then.
 *
 * Takes the raw saved text, returns null for anything unusable or older than
 * the offline copy is kept.
 */
export function parseStoredUser(raw: string | null, now: number = Date.now()): { id: string; email: string | null } | null {
  if (!raw) return null
  try {
    const s = JSON.parse(raw) as { user?: { id?: unknown; email?: unknown }; refresh_token?: unknown; expires_at?: unknown }
    const id = s.user?.id
    if (typeof id !== 'string' || !id || typeof s.refresh_token !== 'string' || !s.refresh_token) return null
    if (typeof s.expires_at === 'number' && now - s.expires_at * 1000 > CACHE_MAX_AGE) return null
    return { id, email: typeof s.user?.email === 'string' ? s.user.email : null }
  } catch {
    return null
  }
}
