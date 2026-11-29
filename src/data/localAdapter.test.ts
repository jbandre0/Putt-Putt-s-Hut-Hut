import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { draft } from '../domain/defaults'
import { generateSeed } from '../domain/seed/generate'
import { validateBundle } from './adapter'
import { LocalAdapter } from './localAdapter'

let n = 0
const opened: LocalAdapter[] = []
async function fresh(): Promise<LocalAdapter> {
  const a = await LocalAdapter.open(`test-${++n}-${Math.random()}`)
  opened.push(a)
  return a
}
afterEach(async () => {
  while (opened.length) await opened.pop()!.destroy()
})

describe('LocalAdapter', () => {
  it('upserts, gets, lists, and stamps household and version', async () => {
    const a = await fresh()
    const [d] = await a.upsert('discs', draft('discs', { mold: 'Buzzz' }))
    expect(d!.household_id).toBe(a.householdId)
    expect(d!.version).toBe(1)
    expect((await a.get('discs', d!.id))?.mold).toBe('Buzzz')
    const [d2] = await a.upsert('discs', { ...d!, mold: 'Buzzz SS' })
    expect(d2!.version).toBe(2)
    expect(await a.list('discs')).toHaveLength(1)
  })

  it('update merges a patch and bumps version', async () => {
    const a = await fresh()
    const [d] = await a.upsert('discs', draft('discs', { mold: 'Zone', color: 'Red' }))
    const u = await a.update('discs', d!.id, { color: 'Blue' })
    expect(u.mold).toBe('Zone')
    expect(u.color).toBe('Blue')
    expect(u.version).toBe(2)
  })

  it('delete is a soft delete and restore brings it back', async () => {
    const a = await fresh()
    const [d] = await a.upsert('discs', draft('discs', { mold: 'Luna' }))
    await a.delete('discs', d!.id)
    expect(await a.list('discs')).toHaveLength(0)
    expect(await a.list('discs', { includeDeleted: true })).toHaveLength(1)
    await a.restore('discs', d!.id)
    expect(await a.list('discs')).toHaveLength(1)
  })

  it('export then import into a blank household restores everything', async () => {
    const src = await fresh()
    const seed = generateSeed(50, 7)
    await src.upsert('locations', seed.locations)
    await src.upsert('discs', seed.discs)
    await src.delete('discs', seed.discs[0]!.id)
    const buy = draft('transactions', { type: 'buy', amount_cents: 1500 })
    const refund = draft('transactions', { type: 'refund', amount_cents: 1500, reverses_transaction_id: buy.id })
    // Refund first on purpose: import must reorder so the original lands first.
    await src.upsert('transactions', [refund, buy])
    await src.updateSettings({ stale_listing_days: 45 })

    const bundle = validateBundle(JSON.parse(JSON.stringify(await src.exportAll())))
    const dst = await fresh()
    const report = await dst.importAll(bundle, { mode: 'replace' })

    expect(report.byTable.discs).toBe(50)
    const discs = await dst.list('discs', { includeDeleted: true })
    expect(discs).toHaveLength(50)
    expect(discs.every((d) => d.household_id === dst.householdId)).toBe(true)
    expect(await dst.list('discs')).toHaveLength(49) // soft delete survived
    expect(await dst.list('locations')).toHaveLength(seed.locations.length)
    expect((await dst.list('transactions')).map((t) => t.type).sort()).toEqual(['buy', 'refund'])
    expect((await dst.getSettings()).stale_listing_days).toBe(45)
  })

  it('replace import soft-deletes rows missing from the bundle', async () => {
    const a = await fresh()
    await a.upsert('discs', draft('discs', { mold: 'Old' }))
    const empty = await (await fresh()).exportAll()
    const r = await a.importAll(empty, { mode: 'replace' })
    expect(r.softDeleted).toBe(1)
    expect(await a.list('discs')).toHaveLength(0)
  })

  it('rejects files that are not exports', () => {
    expect(() => validateBundle({ hello: 1 })).toThrow(/isn't a Putt Putt's Hut Hut export/)
  })
})

describe('generateSeed', () => {
  it('makes 500 plausible, reproducible discs', () => {
    const a = generateSeed(500, 1)
    const b = generateSeed(500, 1)
    expect(a.discs).toHaveLength(500)
    expect(a.discs.map((d) => d.mold)).toEqual(b.discs.map((d) => d.mold))
    for (const d of a.discs) {
      expect(d.weight_g).toBeGreaterThanOrEqual(164)
      expect(d.weight_g).toBeLessThanOrEqual(176)
      expect(d.speed).not.toBeNull()
      expect(d.tags).toContain('test-data')
      if (d.status === 'listed') expect(d.list_price_cents).toBeGreaterThan(0)
    }
    const keepers = a.discs.filter((d) => d.intent === 'keeper').length
    expect(keepers).toBeGreaterThan(200)
    expect(keepers).toBeLessThan(400)
  })
})
