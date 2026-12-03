// Pure conversion between the disc form (strings, as typed) and a disc row.
// Validation mirrors the database CHECK constraints so errors show up in the
// form instead of as a failed save.
import { brandKey } from './catalog/brandSuggest'
import { centsToInput, parseDollars } from './money/format'
import type { Condition, Disc, DiscStatus, DiscType, Draft, Intent, SourceType } from './types'

export interface DiscFormValues {
  manufacturer: string
  mold: string
  plastic: string
  weight_g: string
  color: string
  color_hex: string
  type: DiscType | ''
  speed: string
  glide: string
  turn: string
  fade: string
  personal_speed: string
  personal_glide: string
  personal_turn: string
  personal_fade: string
  condition: Condition | ''
  condition_acquired: Condition | ''
  wear_notes: string
  intent: Intent
  status: DiscStatus
  location_id: string
  stamp: string
  tags: string
  is_special: boolean
  special_notes: string
  estimated_value: string
  notes: string
  acquired_on: string
  acquired_source_type: SourceType | ''
  acquired_source_name: string
  acquired_new: 'new' | 'used' | ''
  previous_owner: string
  acquisition_notes: string
}

export type DiscFormErrors = Partial<Record<keyof DiscFormValues, string>>

const num = (n: number | null | undefined) => (n == null ? '' : String(n))
const txt = (s: string | null | undefined) => s ?? ''

export function discToForm(d: Draft<'discs'>): DiscFormValues {
  return {
    manufacturer: txt(d.manufacturer),
    mold: txt(d.mold),
    plastic: txt(d.plastic),
    weight_g: num(d.weight_g),
    color: txt(d.color),
    color_hex: txt(d.color_hex),
    type: d.type ?? '',
    speed: num(d.speed),
    glide: num(d.glide),
    turn: num(d.turn),
    fade: num(d.fade),
    personal_speed: num(d.personal_speed),
    personal_glide: num(d.personal_glide),
    personal_turn: num(d.personal_turn),
    personal_fade: num(d.personal_fade),
    condition: d.condition ?? '',
    condition_acquired: d.condition_acquired ?? '',
    wear_notes: txt(d.wear_notes),
    intent: d.intent,
    status: d.status,
    location_id: txt(d.location_id),
    stamp: txt(d.stamp),
    tags: d.tags.join(', '),
    is_special: d.is_special,
    special_notes: txt(d.special_notes),
    estimated_value: centsToInput(d.estimated_value_cents),
    notes: txt(d.notes),
    acquired_on: txt(d.acquired_on),
    acquired_source_type: d.acquired_source_type ?? '',
    acquired_source_name: txt(d.acquired_source_name),
    acquired_new: d.acquired_new == null ? '' : d.acquired_new ? 'new' : 'used',
    previous_owner: txt(d.previous_owner),
    acquisition_notes: txt(d.acquisition_notes),
  }
}

const RANGES = {
  speed: [0, 15],
  glide: [0, 7],
  turn: [-6, 2],
  fade: [-1, 6],
} as const

function flightNum(raw: string, field: keyof typeof RANGES, errs: DiscFormErrors, key: keyof DiscFormValues): number | null {
  const s = raw.trim().replace(',', '.').replace(/^\+/, '')
  if (s === '') return null
  const n = Number(s)
  const [lo, hi] = RANGES[field]
  if (!Number.isFinite(n) || n < lo || n > hi) {
    errs[key] = `${field[0]!.toUpperCase() + field.slice(1)} should be between ${lo} and ${hi}`
    return null
  }
  // numeric(3,1): one decimal place
  return Math.round(n * 10) / 10
}

const clean = (s: string) => (s.trim() === '' ? null : s.trim())

export function parseTags(s: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of s.split(',')) {
    const t = raw.trim()
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase())
      out.push(t)
    }
  }
  return out
}

/** Merge form values onto a base draft. Returns errors instead of throwing. */
export function formToDraft(v: DiscFormValues, base: Draft<'discs'>): { draft: Draft<'discs'>; errors: DiscFormErrors } {
  const errors: DiscFormErrors = {}

  let weight: number | null = null
  if (v.weight_g.trim()) {
    const w = Number(v.weight_g.trim())
    if (!Number.isInteger(w) || w < 100 || w > 200) errors.weight_g = 'Weight should be a whole number of grams, 100 to 200'
    else weight = w
  }

  const est = parseDollars(v.estimated_value)
  if (Number.isNaN(est)) errors.estimated_value = 'Enter a dollar amount like 25 or 24.99'

  const hex = v.color_hex.trim()
  if (hex && !/^#[0-9a-fA-F]{6}$/.test(hex)) errors.color_hex = 'Color code should look like #3a7bd5'

  if (v.acquired_on && !/^\d{4}-\d{2}-\d{2}$/.test(v.acquired_on)) errors.acquired_on = 'Pick a date'

  const draft: Draft<'discs'> = {
    ...base,
    manufacturer: clean(v.manufacturer),
    mold: clean(v.mold),
    plastic: clean(v.plastic),
    weight_g: weight,
    color: clean(v.color),
    color_hex: hex ? hex.toLowerCase() : null,
    type: v.type || null,
    speed: flightNum(v.speed, 'speed', errors, 'speed'),
    glide: flightNum(v.glide, 'glide', errors, 'glide'),
    turn: flightNum(v.turn, 'turn', errors, 'turn'),
    fade: flightNum(v.fade, 'fade', errors, 'fade'),
    personal_speed: flightNum(v.personal_speed, 'speed', errors, 'personal_speed'),
    personal_glide: flightNum(v.personal_glide, 'glide', errors, 'personal_glide'),
    personal_turn: flightNum(v.personal_turn, 'turn', errors, 'personal_turn'),
    personal_fade: flightNum(v.personal_fade, 'fade', errors, 'personal_fade'),
    condition: v.condition || null,
    condition_acquired: v.condition_acquired || null,
    wear_notes: clean(v.wear_notes),
    intent: v.intent,
    status: v.status,
    location_id: v.location_id || null,
    stamp: clean(v.stamp),
    tags: parseTags(v.tags),
    is_special: v.is_special,
    special_notes: v.is_special ? clean(v.special_notes) : null,
    estimated_value_cents: est == null || Number.isNaN(est) ? null : est,
    notes: clean(v.notes),
    acquired_on: v.acquired_on || null,
    acquired_source_type: v.acquired_source_type || null,
    acquired_source_name: clean(v.acquired_source_name),
    acquired_new: v.acquired_new === '' ? null : v.acquired_new === 'new',
    previous_owner: clean(v.previous_owner),
    acquisition_notes: clean(v.acquisition_notes),
  }
  // Something real was entered, so it is no longer a draft
  if (draft.mold) draft.is_draft = false
  return { draft, errors }
}

/**
 * Learn type and flight numbers from discs he already owns with the same mold
 * (case-insensitive), preferring the most recently edited one.
 */
export function learnFromCollection(
  mold: string,
  manufacturer: string,
  discs: Disc[],
): Pick<Disc, 'manufacturer' | 'type' | 'speed' | 'glide' | 'turn' | 'fade'> | null {
  const m = mold.trim().toLowerCase()
  if (!m) return null
  const mf = brandKey(manufacturer)
  const matches = discs
    .filter((d) => d.mold?.trim().toLowerCase() === m && (!mf || brandKey(d.manufacturer) === mf))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const best = matches.find((d) => d.speed != null) ?? matches[0]
  if (!best) return null
  return { manufacturer: best.manufacturer, type: best.type, speed: best.speed, glide: best.glide, turn: best.turn, fade: best.fade }
}
