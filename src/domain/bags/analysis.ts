// Bag analysis: where each disc sits on the speed by stability map, which
// spots a bag leaves empty, and which discs overlap. Everything here is a
// suggestion, never a rule. Pros carry backups on purpose.
import { effectiveFlight } from '../discs'
import { typeFromSpeed } from '../import/mapping'
import type { Disc, DiscType } from '../types'

export type SpeedBand = 'putter' | 'midrange' | 'fairway' | 'distance'
export type StabilityBand = 'under' | 'neutral' | 'over'

export const SPEED_BANDS: readonly SpeedBand[] = ['putter', 'midrange', 'fairway', 'distance']
export const STABILITY_BANDS: readonly StabilityBand[] = ['under', 'neutral', 'over']

export const SPEED_BAND_LABEL: Record<SpeedBand, string> = {
  putter: 'Putter',
  midrange: 'Midrange',
  fairway: 'Fairway',
  distance: 'Distance',
}
export const STABILITY_LABEL: Record<StabilityBand, string> = {
  under: 'Understable',
  neutral: 'Straight',
  over: 'Overstable',
}

/** Speed ranges per band, used to draw the chart rows. Inclusive. */
export const SPEED_RANGES: Record<SpeedBand, [number, number]> = {
  putter: [0, 3],
  midrange: [3.5, 6],
  fairway: [6.5, 9],
  distance: [9.5, 15],
}
/** Stability (turn + fade) ranges per band. */
export const STABILITY_RANGES: Record<StabilityBand, [number, number]> = {
  under: [-7, -1],
  neutral: [-0.5, 2],
  over: [2.5, 8],
}

export interface ChartPoint {
  disc: Disc
  speed: number
  stability: number
  glide: number | null
  speedBand: SpeedBand
  stabilityBand: StabilityBand
  personal: boolean
}

/** turn + fade. Negative turns right (for a right-hand backhand), fade pulls back. */
export function stabilityOf(turn: number | null, fade: number | null): number | null {
  if (turn == null && fade == null) return null
  return (turn ?? 0) + (fade ?? 0)
}

export function stabilityBand(s: number): StabilityBand {
  if (s <= -1) return 'under'
  if (s >= 2.5) return 'over'
  return 'neutral'
}

function speedBandFor(type: DiscType | null, speed: number): SpeedBand {
  if (type && type !== 'other') return type
  return typeFromSpeed(speed) as SpeedBand
}

/** Discs with enough numbers to plot, plus the ones that can't be. */
export function toPoints(discs: Disc[]): { points: ChartPoint[]; unplotted: Disc[] } {
  const points: ChartPoint[] = []
  const unplotted: Disc[] = []
  for (const d of discs) {
    const f = effectiveFlight(d)
    const s = stabilityOf(f.turn, f.fade)
    if (f.speed == null || s == null) {
      unplotted.push(d)
      continue
    }
    points.push({
      disc: d,
      speed: f.speed,
      stability: s,
      glide: f.glide,
      speedBand: speedBandFor(d.type, f.speed),
      stabilityBand: stabilityBand(s),
      personal: d.personal_turn != null || d.personal_fade != null || d.personal_speed != null,
    })
  }
  return { points, unplotted }
}

export type Cell = `${SpeedBand}:${StabilityBand}`
export const cellKey = (s: SpeedBand, t: StabilityBand): Cell => `${s}:${t}`

export function coverage(points: ChartPoint[]): Map<Cell, ChartPoint[]> {
  const m = new Map<Cell, ChartPoint[]>()
  for (const sb of SPEED_BANDS) for (const tb of STABILITY_BANDS) m.set(cellKey(sb, tb), [])
  for (const p of points) m.get(cellKey(p.speedBand, p.stabilityBand))!.push(p)
  return m
}

// Why each empty spot can matter. Plain language, no rules.
const WHY: Partial<Record<Cell, string>> = {
  'putter:over': 'handy for windy approaches and spike shots',
  'putter:under': 'nice for soft, turning approach lines',
  'midrange:under': 'good for gentle turnovers and right-curving lines',
  'midrange:neutral': 'the dead-straight workhorse shot',
  'midrange:over': 'reliable in headwinds and for forehand flicks',
  'fairway:under': 'for hyzer flips and long turnovers',
  'fairway:neutral': 'controlled, straight fairway lines',
  'fairway:over': 'for headwinds, skips, and dependable fades',
  'distance:under': 'easy distance and big turnover shots',
  'distance:neutral': 'max distance with a predictable finish',
  'distance:over': 'for big headwinds and power forehands',
}

export interface GapSuggestion {
  cell: Cell
  speedBand: SpeedBand
  stabilityBand: StabilityBand
  message: string
  /** Discs he owns, not in this bag, that would fill the spot. Best first. */
  candidates: Disc[]
}

/**
 * Empty spots in a bag, with candidates from the rest of the collection.
 * Putter gaps other than "straight" are softer suggestions, so they are only
 * mentioned when the bag has room.
 */
export function findGaps(bag: Disc[], collection: Disc[], opts: { roomLeft: number }): GapSuggestion[] {
  const { points } = toPoints(bag)
  const cov = coverage(points)
  const inBag = new Set(bag.map((d) => d.id))
  const { points: others } = toPoints(collection.filter((d) => !inBag.has(d.id) && (d.status === 'owned' || d.status === 'listed')))
  const out: GapSuggestion[] = []
  for (const sb of SPEED_BANDS) {
    for (const tb of STABILITY_BANDS) {
      const key = cellKey(sb, tb)
      if (cov.get(key)!.length > 0) continue
      if (sb === 'putter' && tb !== 'neutral' && opts.roomLeft <= 0) continue
      const why = WHY[key]
      const label = `${STABILITY_LABEL[tb].toLowerCase()} ${SPEED_BAND_LABEL[sb].toLowerCase()}`
      const candidates = others
        .filter((p) => p.speedBand === sb && p.stabilityBand === tb)
        .sort((a, b) => (a.disc.intent === b.disc.intent ? 0 : a.disc.intent === 'keeper' ? -1 : 1) || a.speed - b.speed)
        .map((p) => p.disc)
      out.push({
        cell: key,
        speedBand: sb,
        stabilityBand: tb,
        message: `No ${label} yet${why ? `, ${why}` : ''}.`,
        candidates,
      })
    }
  }
  return out
}

export interface Overlap {
  discs: Disc[]
  sameMold: boolean
  message: string
}

const close = (a: number | null, b: number | null, tol: number) => a == null || b == null ? a == null && b == null : Math.abs(a - b) <= tol

/**
 * Groups of bag discs that fly about the same: same speed band, speed within
 * 1, glide within 1, turn and fade each within 0.5.
 */
export function findOverlaps(bag: Disc[]): Overlap[] {
  const { points } = toPoints(bag)
  const parent = points.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i]!
      const b = points[j]!
      if (a.speedBand !== b.speedBand) continue
      const fa = effectiveFlight(a.disc)
      const fb = effectiveFlight(b.disc)
      if (close(fa.speed, fb.speed, 1) && close(fa.glide, fb.glide, 1) && close(fa.turn, fb.turn, 0.5) && close(fa.fade, fb.fade, 0.5)) {
        parent[find(j)] = find(i)
      }
    }
  }
  const groups = new Map<number, Disc[]>()
  points.forEach((p, i) => {
    const r = find(i)
    groups.set(r, [...(groups.get(r) ?? []), p.disc])
  })
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((discs) => {
      const molds = new Set(discs.map((d) => (d.mold ?? '').toLowerCase()))
      const sameMold = molds.size === 1
      const names = discs.map((d) => `${d.mold ?? 'Disc'}${d.weight_g ? ` ${d.weight_g}g` : ''}`).join(', ')
      return {
        discs,
        sameMold,
        message: sameMold
          ? `${names} are the same mold. Backups or different wear levels? Then all good.`
          : `${names} fly about the same. If that isn't on purpose, one slot could go to a gap.`,
      }
    })
}

/** Order discs the way a bag is usually read: putters first, then by speed. */
export function bagOrder(discs: Disc[]): Disc[] {
  const rank: Record<string, number> = { putter: 0, midrange: 1, fairway: 2, distance: 3, other: 4 }
  return [...discs].sort((a, b) => {
    const fa = effectiveFlight(a)
    const fb = effectiveFlight(b)
    return (
      (rank[a.type ?? 'other'] ?? 4) - (rank[b.type ?? 'other'] ?? 4) ||
      (fa.speed ?? 99) - (fb.speed ?? 99) ||
      (stabilityOf(fa.turn, fa.fade) ?? 0) - (stabilityOf(fb.turn, fb.fade) ?? 0) ||
      (a.mold ?? '').localeCompare(b.mold ?? '')
    )
  })
}
