// Mold autocomplete. Merges three sources:
//   custom   molds he saved (household mold_catalog rows)
//   catalog  the bundled starter catalog
//   yours    molds that only exist on his own discs
// Flight numbers prefer custom, then catalog, then his most recent disc.
import type { Disc, DiscType, MoldCatalogEntry } from '../types'
import { brandKey } from './brandSuggest'
import { CATALOG, type CatalogMold } from './molds'

export interface MoldSuggestion {
  key: string
  manufacturer: string | null
  mold: string
  type: DiscType | null
  speed: number | null
  glide: number | null
  turn: number | null
  fade: number | null
  source: 'custom' | 'catalog' | 'yours'
  /** How many of his discs (in any status) are this mold. */
  owned: number
}

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
export const moldKey = (manufacturer: string | null | undefined, mold: string) => `${brandKey(manufacturer)}|${norm(mold)}`

export function buildMoldIndex(input: {
  catalog?: CatalogMold[]
  custom?: MoldCatalogEntry[]
  discs?: Disc[]
}): MoldSuggestion[] {
  const out = new Map<string, MoldSuggestion>()
  const owned = new Map<string, number>()
  const latest = new Map<string, Disc>()
  for (const d of input.discs ?? []) {
    if (!d.mold?.trim()) continue
    const k = moldKey(d.manufacturer, d.mold)
    owned.set(k, (owned.get(k) ?? 0) + 1)
    const prev = latest.get(k)
    if (!prev || d.updated_at > prev.updated_at) latest.set(k, d)
  }

  for (const c of input.custom ?? []) {
    if (c.deleted_at) continue
    const k = moldKey(c.manufacturer, c.mold)
    out.set(k, {
      key: k, manufacturer: c.manufacturer, mold: c.mold, type: c.type,
      speed: c.speed, glide: c.glide, turn: c.turn, fade: c.fade, source: 'custom', owned: 0,
    })
  }
  for (const c of input.catalog ?? CATALOG) {
    const k = moldKey(c.manufacturer, c.mold)
    if (out.has(k)) continue
    const [speed, glide, turn, fade] = c.flight
    out.set(k, { key: k, manufacturer: c.manufacturer, mold: c.mold, type: c.type, speed, glide, turn, fade, source: 'catalog', owned: 0 })
  }
  for (const [k, d] of latest) {
    if (out.has(k)) continue
    out.set(k, {
      key: k, manufacturer: d.manufacturer, mold: d.mold!.trim(), type: d.type,
      speed: d.speed, glide: d.glide, turn: d.turn, fade: d.fade, source: 'yours', owned: 0,
    })
  }
  for (const s of out.values()) s.owned = owned.get(s.key) ?? 0
  return [...out.values()]
}

/**
 * Rank suggestions for what he has typed. Every word must match the start of
 * a word in "brand mold" or appear inside the mold. Molds he owns rank higher.
 */
export function suggestMolds(index: MoldSuggestion[], query: string, limit = 8): MoldSuggestion[] {
  const q = norm(query)
  if (!q) return []
  const terms = q.split(' ')
  const scored: Array<{ s: MoldSuggestion; score: number }> = []
  for (const s of index) {
    const mold = norm(s.mold)
    const all = `${norm(s.manufacturer)} ${mold}`
    const words = all.split(/[\s-]+/)
    let ok = true
    for (const t of terms) {
      if (!words.some((w) => w.startsWith(t)) && !mold.includes(t)) {
        ok = false
        break
      }
    }
    if (!ok) continue
    let score = 0
    if (mold === q) score += 100
    else if (mold.startsWith(q)) score += 60
    else if (mold.split(/[\s-]+/).some((w) => w.startsWith(terms[0]!))) score += 30
    score += Math.min(s.owned, 20) * 2
    if (s.source === 'custom') score += 5
    scored.push({ s, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.s.mold.localeCompare(b.s.mold))
    .slice(0, limit)
    .map((x) => x.s)
}

/** Exact lookup, used by import to fill in missing numbers. */
export function findMold(index: MoldSuggestion[], manufacturer: string | null, mold: string): MoldSuggestion | null {
  const exact = index.find((s) => s.key === moldKey(manufacturer, mold))
  if (exact) return exact
  if (!manufacturer) {
    const hits = index.filter((s) => norm(s.mold) === norm(mold))
    if (hits.length === 1) return hits[0]!
  }
  return null
}
