// Spreadsheet import: guess which column is which, then turn each row into a
// disc draft with friendly errors and warnings. Pure, so it is easy to test
// against real-world messy spreadsheets.
import { findMold, type MoldSuggestion } from '../catalog/suggest'
import { hexForColorName } from '../colors'
import { draft } from '../defaults'
import { parseDollars } from '../money/format'
import type { Condition, DiscStatus, DiscType, Draft, Intent, LocationKind } from '../types'

export type ImportField =
  | 'ignore'
  | 'mold'
  | 'manufacturer'
  | 'plastic'
  | 'weight_g'
  | 'color'
  | 'type'
  | 'speed'
  | 'glide'
  | 'turn'
  | 'fade'
  | 'flight'
  | 'condition'
  | 'intent'
  | 'status'
  | 'location'
  | 'tags'
  | 'stamp'
  | 'notes'
  | 'acquired_on'
  | 'acquired_source_name'
  | 'acquired_new'
  | 'price_paid'
  | 'estimated_value'
  | 'is_special'

export const FIELD_LABELS: Record<ImportField, string> = {
  ignore: "Don't import",
  mold: 'Mold',
  manufacturer: 'Brand',
  plastic: 'Plastic',
  weight_g: 'Weight',
  color: 'Color',
  type: 'Type',
  speed: 'Speed',
  glide: 'Glide',
  turn: 'Turn',
  fade: 'Fade',
  flight: 'Flight numbers (all 4 in one cell)',
  condition: 'Condition',
  intent: 'Keeper or flip',
  status: 'Status',
  location: 'Location',
  tags: 'Tags',
  stamp: 'Stamp',
  notes: 'Notes',
  acquired_on: 'Date acquired',
  acquired_source_name: 'Where acquired',
  acquired_new: 'New or used',
  price_paid: 'Price paid',
  estimated_value: 'Estimated value',
  is_special: 'Special',
}

// Normalized header text -> field. Headers are lowercased with everything but
// letters and digits removed before lookup.
const SYNONYMS: Array<[ImportField, string[]]> = [
  ['mold', ['mold', 'mould', 'disc', 'discname', 'name', 'model']],
  ['manufacturer', ['brand', 'manufacturer', 'mfr', 'mfg', 'maker', 'company']],
  ['plastic', ['plastic', 'plastictype', 'material', 'line']],
  ['weight_g', ['weight', 'wt', 'wtg', 'grams', 'g', 'weightg', 'weightgrams', 'weightingrams', 'mass']],
  ['color', ['color', 'colour', 'col']],
  ['type', ['type', 'disctype', 'category', 'class']],
  ['speed', ['speed', 'spd', 's']],
  ['glide', ['glide', 'gld']],
  ['turn', ['turn', 'trn', 't']],
  ['fade', ['fade', 'fd', 'f']],
  ['flight', ['flight', 'flightnumbers', 'numbers', 'flightnums', 'sgtf']],
  ['condition', ['condition', 'cond', 'wear', 'grade', 'rating']],
  ['intent', ['keeperorflip', 'intent', 'keepflip', 'keepsell', 'purpose', 'forsale']],
  ['status', ['status', 'state', 'sold']],
  ['location', ['location', 'where', 'storage', 'spot', 'bin', 'shelf']],
  ['tags', ['tags', 'tag', 'labels', 'keywords']],
  ['stamp', ['stamp', 'stampname', 'edition', 'run']],
  ['notes', ['notes', 'note', 'comments', 'comment', 'description']],
  ['acquired_on', ['acquired', 'dateacquired', 'datebought', 'purchasedate', 'bought', 'date', 'purchased']],
  ['acquired_source_name', ['source', 'wherebought', 'from', 'seller', 'store', 'boughtfrom', 'wherefrom']],
  ['acquired_new', ['neworused', 'newused', 'new', 'used']],
  ['price_paid', ['pricepaid', 'paid', 'cost', 'price', 'purchaseprice', 'buyprice', 'costbasis']],
  ['estimated_value', ['estimatedvalue', 'value', 'estvalue', 'worth', 'marketvalue']],
  ['is_special', ['special', 'limited', 'specialedition', 'collectible']],
]

export const normHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Best guess for each header. Each field is used at most once. */
export function guessMapping(headers: string[]): Record<string, ImportField> {
  const used = new Set<ImportField>()
  const out: Record<string, ImportField> = {}
  for (const h of headers) {
    const n = normHeader(h)
    let hit: ImportField = 'ignore'
    for (const [field, names] of SYNONYMS) {
      if (!used.has(field) && names.includes(n)) {
        hit = field
        break
      }
    }
    if (hit !== 'ignore') used.add(hit)
    out[h] = hit
  }
  return out
}

// ----------------------------------------------------------------- parsers

const lc = (s: string) => s.trim().toLowerCase()

export function parseType(raw: string): DiscType | null {
  const s = lc(raw)
  if (!s) return null
  if (/^(putt|putter|pa|putt\s*&?\s*approach|approach putter)/.test(s)) return 'putter'
  if (/^(mid|midrange|mid-range|approach)/.test(s)) return 'midrange'
  if (/^(fairway|fw|control|hybrid)/.test(s)) return 'fairway'
  if (/^(distance|driver|dd|drive)/.test(s)) return 'distance'
  return 'other'
}

export function parseCondition(raw: string): Condition | null {
  const s = lc(raw)
  if (!s) return null
  const n = Number(s.replace(/\/\s*10$/, ''))
  if (Number.isFinite(n) && n >= 1 && n <= 10) {
    if (n >= 10) return 'new'
    if (n >= 9) return 'like_new'
    if (n >= 7) return 'good'
    if (n >= 5) return 'fair'
    if (n >= 3) return 'beat_in'
    return 'ruined'
  }
  if (/like\s*new|lnib|near mint|^9/.test(s)) return 'like_new'
  if (/^(new|mint|unthrown|nib|brand new)/.test(s)) return 'new'
  if (/ruin|trash|destroyed|broken/.test(s)) return 'ruined'
  if (/beat|worn|seasoned|thrashed/.test(s)) return 'beat_in'
  if (/fair|used|ok/.test(s)) return 'fair'
  if (/good|great|excellent/.test(s)) return 'good'
  return null
}

export function parseIntent(raw: string): Intent | null {
  const s = lc(raw)
  if (!s) return null
  if (/flip|sell|sale|trade|resale|inventory/.test(s)) return 'flip'
  if (/keep|bag|collection|personal|mine|no/.test(s)) return 'keeper'
  if (/^(yes|y|true|x)$/.test(s)) return 'flip' // "For sale?" column with yes
  return null
}

export function parseStatus(raw: string): DiscStatus | null {
  const s = lc(raw)
  if (!s) return null
  if (/sold/.test(s)) return 'sold'
  if (/list|posted|for sale/.test(s)) return 'listed'
  if (/trade/.test(s)) return 'traded'
  if (/gift|gave/.test(s)) return 'gifted'
  if (/lost|missing/.test(s)) return 'lost'
  if (/own|have|in stock|available|yes/.test(s)) return 'owned'
  return null
}

export function parseBool(raw: string): boolean | null {
  const s = lc(raw)
  if (!s) return null
  if (/^(y|yes|true|x|1|special|limited)$/.test(s)) return true
  if (/^(n|no|false|0)$/.test(s)) return false
  return null
}

export function parseNewUsed(raw: string): boolean | null {
  const s = lc(raw)
  if (!s) return null
  if (/^(new|n|yes|y|true|unthrown)/.test(s)) return true
  if (/^(used|u|no|false|pre)/.test(s)) return false
  return null
}

/** Rough type from speed: 1-3 putter, 4-6 midrange, 6.5-9 fairway, 9.5+ distance. */
export function typeFromSpeed(speed: number): DiscType {
  if (speed <= 3) return 'putter'
  if (speed <= 6) return 'midrange'
  if (speed <= 9) return 'fairway'
  return 'distance'
}

/** "175", "175g", "175 g", "173-175" (takes the first). */
export function parseWeight(raw: string): { value: number | null; warning?: string } {
  const s = raw.trim()
  if (!s) return { value: null }
  const m = /^(\d{2,3})(?:\s*-\s*\d{2,3})?\s*(g|gr|grams)?$/i.exec(s)
  if (!m) return { value: null, warning: `Weight "${s}" not understood` }
  const n = Number(m[1])
  if (n < 100 || n > 200) return { value: null, warning: `Weight ${n}g looks off, skipped` }
  return { value: n, warning: s.includes('-') ? `Weight range "${s}", used ${n}` : undefined }
}

const RANGES = { speed: [0, 15], glide: [0, 7], turn: [-6, 2], fade: [-1, 6] } as const

export function parseFlightNum(raw: string, field: keyof typeof RANGES): { value: number | null; warning?: string } {
  const s = raw.trim().replace(',', '.').replace(/^\+/, '')
  if (!s) return { value: null }
  const n = Number(s)
  const [lo, hi] = RANGES[field]
  if (!Number.isFinite(n) || n < lo || n > hi) return { value: null, warning: `${field} "${raw.trim()}" skipped` }
  return { value: Math.round(n * 10) / 10 }
}

/** "12/5/-1/3", "12 | 5 | -1 | 3", "12,5,-1,3" */
export function parseFlightCombined(raw: string): Partial<Record<keyof typeof RANGES, number>> | null {
  const s = raw.trim()
  if (!s) return null
  const parts = s.split(/\s*[|/,;]\s*|\s+/).filter(Boolean)
  if (parts.length !== 4) return null
  const keys = ['speed', 'glide', 'turn', 'fade'] as const
  const out: Partial<Record<keyof typeof RANGES, number>> = {}
  for (const [i, k] of keys.entries()) {
    const v = parseFlightNum(parts[i]!, k).value
    if (v == null) return null
    out[k] = v
  }
  return out
}

/** ISO, M/D/YYYY, M/D/YY, M-D-YYYY, or a bare year. */
export function parseDate(raw: string): { value: string | null; warning?: string } {
  const s = raw.trim()
  if (!s) return { value: null }
  const pad = (n: number) => String(n).padStart(2, '0')
  const valid = (y: number, m: number, d: number) => {
    const dt = new Date(Date.UTC(y, m - 1, d))
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
  }
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (valid(y, mo, d)) return { value: `${y}-${pad(mo)}-${pad(d)}` }
  }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s)
  if (m) {
    let y = Number(m[3])
    if (y < 100) y += y > 70 ? 1900 : 2000
    const [mo, d] = [Number(m[1]), Number(m[2])]
    if (valid(y, mo, d)) return { value: `${y}-${pad(mo)}-${pad(d)}` }
  }
  m = /^(19|20)\d{2}$/.exec(s)
  if (m) return { value: `${s}-01-01`, warning: `Only a year given, used Jan 1, ${s}` }
  return { value: null, warning: `Date "${s}" not understood` }
}

export function parseTagsCell(raw: string): string[] {
  return [...new Set(raw.split(/[,;]/).map((t) => t.trim()).filter(Boolean))]
}

// --------------------------------------------------------------- rows

export interface ParsedRow {
  index: number
  draft: Draft<'discs'> | null
  pricePaidCents: number | null
  locationName: string | null
  errors: string[]
  warnings: string[]
}

export function parseRow(
  raw: Record<string, string>,
  mapping: Record<string, ImportField>,
  index: number,
  moldIndex: MoldSuggestion[],
): ParsedRow {
  const errors: string[] = []
  const warnings: string[] = []
  const get = (field: ImportField): string => {
    for (const [h, f] of Object.entries(mapping)) if (f === field) return String(raw[h] ?? '').trim()
    return ''
  }
  const has = (field: ImportField) => Object.values(mapping).includes(field)

  const allBlank = Object.entries(mapping).every(([h, f]) => f === 'ignore' || !String(raw[h] ?? '').trim())
  if (allBlank) return { index, draft: null, pricePaidCents: null, locationName: null, errors: ['Empty row'], warnings }

  const mold = get('mold')
  const manufacturer = get('manufacturer')
  if (!mold && !manufacturer) errors.push('No mold or brand')

  const d = draft('discs', {
    mold: mold || null,
    manufacturer: manufacturer || null,
    plastic: get('plastic') || null,
    stamp: get('stamp') || null,
    notes: get('notes') || null,
    acquired_source_name: get('acquired_source_name') || null,
  })

  const w = parseWeight(get('weight_g'))
  d.weight_g = w.value
  if (w.warning) warnings.push(w.warning)

  const color = get('color')
  if (color) {
    d.color = color
    d.color_hex = hexForColorName(color)
  }

  if (has('type')) {
    const t = get('type')
    d.type = parseType(t)
    if (t && d.type === 'other') warnings.push(`Type "${t}" set to Other`)
  }

  const combined = parseFlightCombined(get('flight'))
  if (get('flight') && !combined) warnings.push(`Flight numbers "${get('flight')}" not understood`)
  for (const k of ['speed', 'glide', 'turn', 'fade'] as const) {
    const single = parseFlightNum(get(k), k)
    if (single.warning) warnings.push(single.warning)
    d[k] = single.value ?? combined?.[k] ?? null
  }

  // Fill gaps from the catalog or his history
  if (mold && (d.type == null || d.speed == null)) {
    const hit = findMold(moldIndex, manufacturer || null, mold)
    if (hit) {
      const filled: string[] = []
      if (d.type == null && hit.type) {
        d.type = hit.type
        filled.push('type')
      }
      if (d.speed == null && d.glide == null && d.turn == null && d.fade == null && hit.speed != null) {
        d.speed = hit.speed
        d.glide = hit.glide
        d.turn = hit.turn
        d.fade = hit.fade
        filled.push('flight numbers')
      }
      if (!d.manufacturer && hit.manufacturer) {
        d.manufacturer = hit.manufacturer
        filled.push('brand')
      }
      if (filled.length) warnings.push(`Filled ${filled.join(' and ')} from the mold catalog`)
    }
  }

  // Last resort: guess the type from speed so the flight chart can place it
  if (d.type == null && d.speed != null) {
    d.type = typeFromSpeed(d.speed)
    warnings.push(`Type guessed as ${d.type} from speed ${d.speed}`)
  }

  const cond = get('condition')
  if (cond) {
    d.condition = parseCondition(cond)
    if (!d.condition) warnings.push(`Condition "${cond}" not understood`)
  }

  const intent = get('intent')
  if (intent) {
    const i = parseIntent(intent)
    if (i) d.intent = i
    else warnings.push(`Keeper or flip "${intent}" not understood, set to Keeper`)
  }

  const status = get('status')
  if (status) {
    const s = parseStatus(status)
    if (s) d.status = s
    else warnings.push(`Status "${status}" not understood, set to In the hut`)
  }

  const tags = get('tags')
  if (tags) d.tags = parseTagsCell(tags)

  const date = parseDate(get('acquired_on'))
  d.acquired_on = date.value
  if (date.warning) warnings.push(date.warning)

  const nu = get('acquired_new')
  if (nu) d.acquired_new = parseNewUsed(nu)

  const special = get('is_special')
  if (special) {
    const b = parseBool(special)
    d.is_special = b ?? true
    if (b == null) d.special_notes = special
  }

  const est = parseDollars(get('estimated_value'))
  if (Number.isNaN(est)) warnings.push(`Estimated value "${get('estimated_value')}" not understood`)
  else d.estimated_value_cents = est

  const paidRaw = get('price_paid')
  const paid = parseDollars(paidRaw)
  if (Number.isNaN(paid)) warnings.push(`Price paid "${paidRaw}" not understood`)

  return {
    index,
    draft: errors.length ? null : d,
    pricePaidCents: paid == null || Number.isNaN(paid) ? null : paid,
    locationName: get('location') || null,
    errors,
    warnings,
  }
}

export function parseAll(
  rows: Array<Record<string, string>>,
  mapping: Record<string, ImportField>,
  moldIndex: MoldSuggestion[],
): ParsedRow[] {
  return rows.map((r, i) => parseRow(r, mapping, i, moldIndex)).filter((p) => !p.errors.includes('Empty row'))
}

/** Guess what kind of place a location name is, for locations an import creates. */
export function guessLocationKind(name: string): LocationKind {
  const s = name.toLowerCase()
  if (/\b(car|trunk|truck|van|jeep)\b/.test(s)) return 'car'
  if (/\b(bag|backpack|cart)\b/.test(s)) return 'bag'
  if (/\b(shelf|shelves|rack|wall)\b/.test(s)) return 'shelf'
  if (/\b(bin|tote|box|storage|crate|closet|garage)\b/.test(s)) return 'storage'
  if (/\b(shipped|mailed|sent)\b/.test(s)) return 'shipped'
  return 'other'
}
