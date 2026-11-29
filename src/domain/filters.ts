// Pure filtering and sorting for the collection. Fast enough to run on every
// keystroke over 500+ discs.
import { CONDITIONS, type Condition, type Disc, type DiscStatus, type DiscType, type Intent } from './types'
import { effectiveFlight, searchText } from './discs'

export interface DiscFilters {
  q: string
  types: DiscType[]
  manufacturers: string[]
  plastics: string[]
  colors: string[]
  conditions: Condition[]
  intent: Intent | null
  /** Empty means "in the hut" (owned or listed). */
  statuses: DiscStatus[]
  /** Location ids, or "none" for discs with no location. */
  locationIds: string[]
  tags: string[]
  inBag: 'yes' | 'no' | null
  special: boolean | null
  drafts: boolean | null
  weightMin: number | null
  weightMax: number | null
}

export const DEFAULT_FILTERS: DiscFilters = {
  q: '',
  types: [],
  manufacturers: [],
  plastics: [],
  colors: [],
  conditions: [],
  intent: null,
  statuses: [],
  locationIds: [],
  tags: [],
  inBag: null,
  special: null,
  drafts: null,
  weightMin: null,
  weightMax: null,
}

export type SortKey =
  | 'mold'
  | 'manufacturer'
  | 'added'
  | 'updated'
  | 'acquired'
  | 'weight'
  | 'speed'
  | 'stability'
  | 'condition'

export interface DiscSort {
  key: SortKey
  dir: 'asc' | 'desc'
}

export const DEFAULT_SORT: DiscSort = { key: 'mold', dir: 'asc' }

export const SORT_LABELS: Record<SortKey, string> = {
  mold: 'Mold',
  manufacturer: 'Brand',
  added: 'Date added',
  updated: 'Recently edited',
  acquired: 'Date acquired',
  weight: 'Weight',
  speed: 'Speed',
  stability: 'Stability',
  condition: 'Condition',
}

const IN_HUT: ReadonlySet<DiscStatus> = new Set(['owned', 'listed'])

export interface FilterContext {
  /** Ids of discs currently in any bag. */
  baggedIds: ReadonlySet<string>
}

const lc = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

function inSet(value: string | null | undefined, wanted: string[]): boolean {
  if (wanted.length === 0) return true
  const v = lc(value)
  return wanted.some((w) => lc(w) === v)
}

export function matchesFilters(d: Disc, f: DiscFilters, ctx: FilterContext, text?: string): boolean {
  if (f.statuses.length ? !f.statuses.includes(d.status) : !IN_HUT.has(d.status)) return false
  if (f.types.length && (!d.type || !f.types.includes(d.type))) return false
  if (!inSet(d.manufacturer, f.manufacturers)) return false
  if (!inSet(d.plastic, f.plastics)) return false
  if (!inSet(d.color, f.colors)) return false
  if (f.conditions.length && (!d.condition || !f.conditions.includes(d.condition))) return false
  if (f.intent && d.intent !== f.intent) return false
  if (f.locationIds.length) {
    const key = d.location_id ?? 'none'
    if (!f.locationIds.includes(key)) return false
  }
  if (f.tags.length && !f.tags.every((t) => d.tags.some((x) => lc(x) === lc(t)))) return false
  if (f.inBag === 'yes' && !ctx.baggedIds.has(d.id)) return false
  if (f.inBag === 'no' && ctx.baggedIds.has(d.id)) return false
  if (f.special != null && d.is_special !== f.special) return false
  if (f.drafts != null && d.is_draft !== f.drafts) return false
  if (f.weightMin != null && (d.weight_g == null || d.weight_g < f.weightMin)) return false
  if (f.weightMax != null && (d.weight_g == null || d.weight_g > f.weightMax)) return false
  const q = lc(f.q)
  if (q) {
    const hay = text ?? searchText(d)
    if (!q.split(/\s+/).every((t) => hay.includes(t))) return false
  }
  return true
}

export function applyFilters(discs: Disc[], f: DiscFilters, ctx: FilterContext): Disc[] {
  return discs.filter((d) => matchesFilters(d, f, ctx))
}

const CONDITION_RANK = new Map(CONDITIONS.map((c, i) => [c, i]))

function sortValue(d: Disc, key: SortKey): string | number | null {
  switch (key) {
    case 'mold':
      return lc(d.mold) || null
    case 'manufacturer':
      return lc(d.manufacturer) || null
    case 'added':
      return d.created_at
    case 'updated':
      return d.updated_at
    case 'acquired':
      return d.acquired_on
    case 'weight':
      return d.weight_g
    case 'speed':
      return effectiveFlight(d).speed
    case 'stability': {
      const f = effectiveFlight(d)
      return f.turn == null && f.fade == null ? null : (f.turn ?? 0) + (f.fade ?? 0)
    }
    case 'condition':
      return d.condition ? (CONDITION_RANK.get(d.condition) ?? null) : null
  }
}

/** Stable sort. Missing values always go last, whatever the direction. */
export function sortDiscs(discs: Disc[], sort: DiscSort): Disc[] {
  const dir = sort.dir === 'asc' ? 1 : -1
  return discs
    .map((d, i) => ({ d, i, v: sortValue(d, sort.key) }))
    .sort((a, b) => {
      if (a.v == null && b.v == null) return a.i - b.i
      if (a.v == null) return 1
      if (b.v == null) return -1
      const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v))
      if (c !== 0) return c * dir
      // Tie-break by mold then weight so lists feel steady
      return lc(a.d.mold).localeCompare(lc(b.d.mold)) || (a.d.weight_g ?? 0) - (b.d.weight_g ?? 0) || a.i - b.i
    })
    .map((x) => x.d)
}

/** Distinct values present in the collection, for filter pickers. */
export function facets(discs: Disc[]): { manufacturers: string[]; plastics: string[]; colors: string[]; tags: string[] } {
  const collect = (get: (d: Disc) => Array<string | null>) => {
    const seen = new Map<string, string>()
    for (const d of discs) for (const v of get(d)) if (v && v.trim() && !seen.has(lc(v))) seen.set(lc(v), v.trim())
    return [...seen.values()].sort((a, b) => a.localeCompare(b))
  }
  return {
    manufacturers: collect((d) => [d.manufacturer]),
    plastics: collect((d) => [d.plastic]),
    colors: collect((d) => [d.color]),
    tags: collect((d) => d.tags),
  }
}

export function countByType(discs: Disc[]): Record<DiscType | 'all', number> {
  const out: Record<DiscType | 'all', number> = { all: 0, putter: 0, midrange: 0, fairway: 0, distance: 0, other: 0 }
  for (const d of discs) {
    out.all++
    out[d.type ?? 'other']++
  }
  return out
}

/** How many filter groups are active (search text and type chips not counted). */
export function activeFilterCount(f: DiscFilters): number {
  let n = 0
  if (f.manufacturers.length) n++
  if (f.plastics.length) n++
  if (f.colors.length) n++
  if (f.conditions.length) n++
  if (f.intent) n++
  if (f.statuses.length) n++
  if (f.locationIds.length) n++
  if (f.tags.length) n++
  if (f.inBag) n++
  if (f.special != null) n++
  if (f.drafts != null) n++
  if (f.weightMin != null || f.weightMax != null) n++
  return n
}

/** Fill in any keys missing from an older saved view. */
export function normalizeFilters(raw: unknown): DiscFilters {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<DiscFilters>
  return { ...DEFAULT_FILTERS, ...r }
}
