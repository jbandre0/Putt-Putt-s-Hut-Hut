// Suggestions for the Brand and Plastic boxes: the supplied lists plus
// whatever is already on his discs, most used first.
import type { Disc } from '../types'
import { BRANDS } from './brands'
import { CATALOG } from './molds'

export interface Option {
  value: string
  /** How many of his discs use it. */
  count: number
}

/** Lowercased, curly apostrophes made straight, extra spaces removed. */
const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim()

/**
 * Compare brand names loosely: "Westside" and "Westside Discs" are the same
 * maker, as are "Latitude64" and "Latitude 64".
 */
export const brandKey = (s: string | null | undefined) => norm(s ?? '').replace(/ discs?$/, '').replace(/ /g, '')

/** The listed spelling of a brand, if it is one we know. */
export function listedBrand(name: string | null | undefined): string | null {
  const k = brandKey(name)
  if (!k) return null
  return BRANDS.find((b) => brandKey(b.name) === k)?.name ?? null
}

function collect(listed: string[], used: Array<string | null>, key: (s: string) => string): Option[] {
  const out = new Map<string, Option>()
  for (const v of listed) if (!out.has(key(v))) out.set(key(v), { value: v, count: 0 })
  for (const raw of used) {
    const v = raw?.trim()
    if (!v) continue
    const k = key(v)
    const hit = out.get(k)
    if (hit) hit.count++
    else out.set(k, { value: v, count: 1 })
  }
  // Most used first; otherwise keep the order the lists are in
  return [...out.values()].map((o, i) => ({ o, i })).sort((a, b) => b.o.count - a.o.count || a.i - b.i).map((x) => x.o)
}

export function brandOptions(discs: Pick<Disc, 'manufacturer'>[]): Option[] {
  const listed = [...BRANDS.map((b) => b.name), ...CATALOG.map((m) => m.manufacturer)]
  return collect(listed, discs.map((d) => d.manufacturer), brandKey)
}

/**
 * Plastics for one brand (its list plus what he has used with it). With no
 * brand, everything listed plus everything he has used.
 */
export function plasticOptions(brand: string, discs: Pick<Disc, 'manufacturer' | 'plastic'>[]): Option[] {
  const k = brandKey(brand)
  if (!k) return collect(BRANDS.flatMap((b) => b.plastics), discs.map((d) => d.plastic), norm)
  const list = BRANDS.find((b) => brandKey(b.name) === k)?.plastics ?? []
  return collect(list, discs.filter((d) => brandKey(d.manufacturer) === k).map((d) => d.plastic), norm)
}

/**
 * Narrow options to what has been typed. Starts-with ranks first, then words
 * that start with each typed word, then anywhere inside.
 */
export function filterOptions(options: Option[], typed: string, limit = 50): Option[] {
  const q = norm(typed)
  if (!q) return options.slice(0, limit)
  const terms = q.split(' ')
  const scored: Array<{ o: Option; s: number; i: number }> = []
  options.forEach((o, i) => {
    const v = norm(o.value)
    const words = v.split(/[ \-/()]+/).filter(Boolean)
    let s: number
    if (v === q) s = 0
    else if (v.startsWith(q)) s = 1
    else if (terms.every((t) => words.some((w) => w.startsWith(t)))) s = 2
    else if (v.includes(q) || v.replace(/[ \-]/g, '').includes(q.replace(/[ \-]/g, ''))) s = 3
    else return
    scored.push({ o, s, i })
  })
  return scored.sort((a, b) => a.s - b.s || a.i - b.i).slice(0, limit).map((x) => x.o)
}

export const sameText = (a: string, b: string) => norm(a) === norm(b)
export const sameBrand = (a: string, b: string) => brandKey(a) === brandKey(b)

/**
 * Whether a plastic can stay in the box when the brand changes. It goes only
 * when it is clearly another maker's: not offered for this brand, but listed
 * or used under a different one. Plastics nobody has heard of are left alone.
 */
export function plasticFits(brand: string, plastic: string, discs: Pick<Disc, 'manufacturer' | 'plastic'>[]): boolean {
  const k = brandKey(brand)
  if (!k || !plastic.trim()) return true
  if (plasticOptions(brand, discs).some((o) => sameText(o.value, plastic))) return true
  return !(
    BRANDS.some((b) => b.plastics.some((p) => sameText(p, plastic))) ||
    discs.some((d) => d.plastic && sameText(d.plastic, plastic) && brandKey(d.manufacturer) !== k)
  )
}
