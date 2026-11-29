// Fake data for performance testing. Deterministic for a given seed, and
// every generated disc is tagged SEED_TAG so it can be removed in one go.
import { draft } from '../defaults'
import type { Condition, Draft, LocationKind, SourceType } from '../types'
import { CATALOG } from '../catalog/molds'
import { SEED_COLORS, SEED_PLASTICS } from './molds'

export const SEED_TAG = 'test-data'

/** mulberry32: tiny seeded PRNG so test data is reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(r: () => number, arr: readonly T[]): T {
  return arr[Math.floor(r() * arr.length)]!
}

function weighted<T>(r: () => number, items: Array<[T, number]>): T {
  const total = items.reduce((s, [, w]) => s + w, 0)
  let x = r() * total
  for (const [v, w] of items) {
    x -= w
    if (x <= 0) return v
  }
  return items[items.length - 1]![0]
}

const SEED_LOCATIONS: Array<[string, LocationKind]> = [
  ['Garage shelf A', 'shelf'],
  ['Garage shelf B', 'shelf'],
  ['Car trunk', 'car'],
  ['Storage bin 1', 'storage'],
  ['Storage bin 2', 'storage'],
  ['Tournament bag', 'bag'],
]

export interface SeedData {
  locations: Draft<'locations'>[]
  discs: Draft<'discs'>[]
}

export function generateSeed(count = 500, seed = 42): SeedData {
  const r = rng(seed)
  const locations = SEED_LOCATIONS.map(([name, kind], i) =>
    draft('locations', { name: `${name} (test)`, kind, sort_order: i }),
  )
  const discs: Draft<'discs'>[] = []
  const start = Date.UTC(2021, 0, 1)
  const span = Date.UTC(2026, 10, 1) - start

  for (let i = 0; i < count; i++) {
    const m = pick(r, CATALOG)
    const [colorName, hex] = pick(r, SEED_COLORS)
    const intent = r() < 0.6 ? 'keeper' : 'flip'
    const status =
      intent === 'flip'
        ? weighted(r, [['owned', 50], ['listed', 30], ['sold', 20]] as Array<['owned' | 'listed' | 'sold', number]>)
        : weighted(r, [['owned', 95], ['lost', 3], ['gifted', 2]] as Array<['owned' | 'lost' | 'gifted', number]>)
    const condition = weighted<Condition>(r, [
      ['new', 25], ['like_new', 25], ['good', 25], ['fair', 12], ['beat_in', 10], ['ruined', 3],
    ])
    const acquired = new Date(start + r() * span).toISOString().slice(0, 10)
    const [speed, glide, turn, fade] = m.flight
    discs.push(
      draft('discs', {
        manufacturer: m.manufacturer,
        mold: m.mold,
        plastic: pick(r, SEED_PLASTICS[m.manufacturer] ?? ['Premium']),
        weight_g: 164 + Math.floor(r() * 13),
        color: colorName,
        color_hex: hex,
        type: m.type,
        speed, glide, turn, fade,
        condition,
        condition_acquired: r() < 0.7 ? 'new' : condition,
        intent,
        status,
        location_id: status === 'sold' ? null : pick(r, locations).id,
        tags: [SEED_TAG],
        is_special: r() < 0.08,
        list_price_cents: status === 'listed' ? (12 + Math.floor(r() * 40)) * 100 : null,
        listed_at: status === 'listed' ? new Date(Date.UTC(2026, 8, 1) + r() * 80 * 864e5).toISOString() : null,
        estimated_value_cents: r() < 0.5 ? (10 + Math.floor(r() * 50)) * 100 : null,
        acquired_on: acquired,
        acquired_source_type: weighted<SourceType>(r, [
          ['retailer', 45], ['tournament', 20], ['individual', 25], ['trade', 10],
        ]),
        acquired_new: r() < 0.65,
      }),
    )
  }
  return { locations, discs }
}
