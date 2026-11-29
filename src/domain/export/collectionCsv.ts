// Collection to spreadsheet rows. Headers are chosen so the importer maps
// them straight back (tested as a round trip).
import { CONDITION_LABEL, STATUS_LABEL, TYPE_LABEL } from '../discs'
import { centsToInput } from '../money/format'
import type { Disc, Location } from '../types'

export const COLLECTION_HEADERS = [
  'Mold', 'Brand', 'Plastic', 'Weight', 'Color', 'Type', 'Speed', 'Glide', 'Turn', 'Fade',
  'Condition', 'Keeper or flip', 'Status', 'Location', 'Tags', 'Stamp', 'Special',
  'Estimated value', 'Date acquired', 'Source', 'New or used', 'Notes',
] as const

const n = (v: number | null) => (v == null ? '' : String(v))

export function collectionRows(discs: Disc[], locations: Location[]): string[][] {
  const locName = new Map(locations.map((l) => [l.id, l.name]))
  return discs.map((d) => [
    d.mold ?? '',
    d.manufacturer ?? '',
    d.plastic ?? '',
    n(d.weight_g),
    d.color ?? '',
    d.type ? TYPE_LABEL[d.type]! : '',
    n(d.speed),
    n(d.glide),
    n(d.turn),
    n(d.fade),
    d.condition ? CONDITION_LABEL[d.condition]! : '',
    d.intent === 'keeper' ? 'Keeper' : 'Flip',
    STATUS_LABEL[d.status] === 'In the hut' ? 'Owned' : STATUS_LABEL[d.status]!,
    d.location_id ? (locName.get(d.location_id) ?? '') : '',
    d.tags.join(', '),
    d.stamp ?? '',
    d.is_special ? d.special_notes || 'Yes' : '',
    centsToInput(d.estimated_value_cents),
    d.acquired_on ?? '',
    d.acquired_source_name ?? '',
    d.acquired_new == null ? '' : d.acquired_new ? 'New' : 'Used',
    d.notes ?? '',
  ])
}
