import { dehydrate, QueryClient, QueryObserver } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { CACHE_MAX_AGE, parseStoredUser, shouldPersist } from './offline'
import { createAppQueryClient } from './queryClient'

const MAX_TIMER = 2 ** 31 - 1 // the longest delay a browser timer accepts (about 24.8 days)
const DISCS_KEY = ['rows', 'household-1', 'discs']

/** Show a screen's data, then leave the screen (nothing watches it any more). */
async function visitAndLeave(client: QueryClient, key: readonly unknown[], rows: unknown[]) {
  const watcher = new QueryObserver(client, { queryKey: key, queryFn: async () => rows })
  const stop = watcher.subscribe(() => undefined)
  await new Promise((r) => setTimeout(r, 20))
  stop()
  await new Promise((r) => setTimeout(r, 100))
}

const savedKeys = (client: QueryClient) =>
  dehydrate(client, { shouldDehydrateQuery: shouldPersist }).queries.map((q) => q.queryKey.join('/'))

describe('the offline copy keeps data after you leave a screen', () => {
  it('uses a cache lifetime a browser timer can actually count', () => {
    const gc = createAppQueryClient().getDefaultOptions().queries?.gcTime as number
    expect(gc === Infinity || gc <= MAX_TIMER).toBe(true)
  })

  it('still has the discs in the saved copy after visiting a screen and leaving it', async () => {
    const client = createAppQueryClient()
    await visitAndLeave(client, DISCS_KEY, [{ id: 'my-disc' }])
    await visitAndLeave(client, ['rows', 'household-1', 'locations'], [])
    expect(savedKeys(client)).toEqual(['rows/household-1/discs', 'rows/household-1/locations'])
  })

  it('shows why the old 30 day setting lost data (a regression guard)', async () => {
    expect(CACHE_MAX_AGE).toBeGreaterThan(MAX_TIMER) // 30 days really is too long for a timer
    const old = new QueryClient({ defaultOptions: { queries: { gcTime: CACHE_MAX_AGE } } })
    await visitAndLeave(old, DISCS_KEY, [{ id: 'my-disc' }])
    expect(savedKeys(old)).toEqual([]) // thrown away as soon as the screen was left
  })

  it('does not save photo links, which expire', async () => {
    const client = createAppQueryClient()
    await visitAndLeave(client, ['photo-url', 'household-1', 'path'], ['https://signed.example/x'])
    expect(savedKeys(client)).toEqual([])
  })
})

describe('a refresh that fails (weak signal)', () => {
  it('keeps the data already saved', async () => {
    const client = createAppQueryClient()
    await client.fetchQuery({ queryKey: DISCS_KEY, queryFn: async () => [{ id: 'my-disc' }] })
    await client
      .fetchQuery({ queryKey: DISCS_KEY, staleTime: 0, retry: false, queryFn: () => Promise.reject(new Error('Failed to fetch')) })
      .catch(() => undefined)
    expect(client.getQueryState(DISCS_KEY)?.status).toBe('error')
    expect(savedKeys(client)).toEqual(['rows/household-1/discs'])
  })

  it('saves nothing for a table that has never loaded', async () => {
    const client = createAppQueryClient()
    await client.fetchQuery({ queryKey: DISCS_KEY, retry: false, queryFn: () => Promise.reject(new Error('no')) }).catch(() => undefined)
    expect(savedKeys(client)).toEqual([])
  })
})

describe('parseStoredUser (opening the app with no signal)', () => {
  const NOW = Date.UTC(2026, 11, 2)
  const saved = (over: object = {}) =>
    JSON.stringify({
      access_token: 'a',
      refresh_token: 'r',
      expires_at: Math.floor(NOW / 1000) - 7200, // expired two hours ago
      user: { id: 'user-1', email: 'someone@example.test' },
      ...over,
    })

  it('finds who was signed in even when the access token has expired', () => {
    expect(parseStoredUser(saved(), NOW)).toEqual({ id: 'user-1', email: 'someone@example.test' })
  })

  it('works without an email', () => {
    expect(parseStoredUser(saved({ user: { id: 'user-2' } }), NOW)).toEqual({ id: 'user-2', email: null })
  })

  it('gives up on a session older than the offline copy is kept', () => {
    const old = Math.floor((NOW - CACHE_MAX_AGE - 1000) / 1000)
    expect(parseStoredUser(saved({ expires_at: old }), NOW)).toBeNull()
  })

  it('rejects anything unusable', () => {
    expect(parseStoredUser(null, NOW)).toBeNull()
    expect(parseStoredUser('', NOW)).toBeNull()
    expect(parseStoredUser('not json', NOW)).toBeNull()
    expect(parseStoredUser(saved({ refresh_token: '' }), NOW)).toBeNull()
    expect(parseStoredUser(saved({ user: {} }), NOW)).toBeNull()
    expect(parseStoredUser(saved({ user: undefined }), NOW)).toBeNull()
  })
})
