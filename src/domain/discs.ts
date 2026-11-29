// Small pure helpers for showing discs. No money math here.
import type { Disc, DiscStatus } from './types'

/** Statuses that mean the disc is physically in the collection. */
export const IN_COLLECTION: ReadonlySet<DiscStatus> = new Set(['owned', 'listed'])

export function inCollection(d: Pick<Disc, 'status'>): boolean {
  return IN_COLLECTION.has(d.status)
}

export function fmtFlightNum(n: number | null): string {
  if (n == null) return '?'
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '')
}

/** Manufacturer numbers, e.g. "12 | 5 | -1 | 3". Missing numbers show as "?". */
export function flightLabel(d: Pick<Disc, 'speed' | 'glide' | 'turn' | 'fade'>): string {
  return [d.speed, d.glide, d.turn, d.fade].map(fmtFlightNum).join(' | ')
}

export function discTitle(d: Pick<Disc, 'mold' | 'is_draft'>): string {
  return d.mold?.trim() || (d.is_draft ? 'Draft disc' : 'Unnamed disc')
}

export function discSubtitle(d: Pick<Disc, 'manufacturer' | 'plastic' | 'weight_g'>): string {
  return [d.manufacturer, d.plastic, d.weight_g ? `${d.weight_g}g` : null].filter(Boolean).join(' · ')
}

export interface Flight {
  speed: number | null
  glide: number | null
  turn: number | null
  fade: number | null
}

/** His own numbers when he has entered them, else the manufacturer's. Per field. */
export function effectiveFlight(d: Pick<Disc, 'speed' | 'glide' | 'turn' | 'fade' | 'personal_speed' | 'personal_glide' | 'personal_turn' | 'personal_fade'>): Flight {
  return {
    speed: d.personal_speed ?? d.speed,
    glide: d.personal_glide ?? d.glide,
    turn: d.personal_turn ?? d.turn,
    fade: d.personal_fade ?? d.fade,
  }
}

export function hasPersonalFlight(d: Pick<Disc, 'personal_speed' | 'personal_glide' | 'personal_turn' | 'personal_fade'>): boolean {
  return d.personal_speed != null || d.personal_glide != null || d.personal_turn != null || d.personal_fade != null
}

export const TYPE_LABEL: Record<string, string> = {
  putter: 'Putter',
  midrange: 'Midrange',
  fairway: 'Fairway',
  distance: 'Distance',
  other: 'Other',
}

export const STATUS_LABEL: Record<string, string> = {
  owned: 'In the hut',
  listed: 'Listed',
  sold: 'Sold',
  traded: 'Traded',
  gifted: 'Gifted',
  lost: 'Lost',
}

/** Lowercased text used for quick search. */
export function searchText(d: Disc): string {
  return [d.mold, d.manufacturer, d.plastic, d.color, d.stamp, d.type, ...d.tags]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export const CONDITION_LABEL: Record<string, string> = {
  new: 'New',
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
  beat_in: 'Beat in',
  ruined: 'Ruined',
}
