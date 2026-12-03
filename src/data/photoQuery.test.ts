import { onlineManager, QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'
import type { DataAdapter } from './adapter'
import { photoUrlQuery } from './photoQuery'

const adapter = (url: () => Promise<string>) =>
  ({ householdId: 'h', photos: { url } }) as unknown as DataAdapter

const settle = (ms = 40) => new Promise((r) => setTimeout(r, ms))

afterEach(() => onlineManager.setOnline(true))

describe('looking up a photo with no signal', () => {
  it('still runs offline, so a saved copy is shown', async () => {
    onlineManager.setOnline(false)
    const client = new QueryClient()
    const watcher = new QueryObserver(client, photoUrlQuery(adapter(async () => 'blob:saved-copy'), 'h/d/p.webp'))
    const stop = watcher.subscribe(() => undefined)
    await settle()
    expect(watcher.getCurrentResult().data).toBe('blob:saved-copy')
    stop()
    client.clear()
  })

  it('reports an error, not an endless wait, when nothing is saved', async () => {
    onlineManager.setOnline(false)
    const client = new QueryClient()
    const options = { ...photoUrlQuery(adapter(async () => Promise.reject(new Error('Failed to fetch'))), 'h/d/x.webp'), retry: 0 }
    const watcher = new QueryObserver(client, options)
    const stop = watcher.subscribe(() => undefined)
    await settle()
    expect(watcher.getCurrentResult().isError).toBe(true)
    stop()
    client.clear()
  })

  it('shows why it was blank before: the usual setting waits for a connection', async () => {
    onlineManager.setOnline(false)
    const client = new QueryClient()
    const { networkMode: _omit, ...usual } = photoUrlQuery(adapter(async () => 'blob:saved-copy'), 'h/d/y.webp')
    void _omit
    const watcher = new QueryObserver(client, usual)
    const stop = watcher.subscribe(() => undefined)
    await settle()
    const r = watcher.getCurrentResult()
    expect(r.fetchStatus).toBe('paused')
    expect(r.data).toBeUndefined()
    stop()
    client.clear()
  })
})
