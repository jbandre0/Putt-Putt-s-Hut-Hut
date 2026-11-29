import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { buildMoldIndex, findMold, suggestMolds } from '../catalog/suggest'
import { draft } from '../defaults'
import { collectionRows, COLLECTION_HEADERS } from '../export/collectionCsv'
import { singleDiscBuy } from '../transactions'
import type { Disc, Location } from '../types'
import {
  guessLocationKind,
  guessMapping,
  parseAll,
  parseCondition,
  parseDate,
  parseFlightCombined,
  parseIntent,
  parseRow,
  parseType,
  parseWeight,
} from './mapping'

const index = buildMoldIndex({})

describe('guessMapping', () => {
  it('maps common spreadsheet headers', () => {
    const m = guessMapping(['Disc', 'Brand', 'Plastic', 'Wt (g)', 'Colour', 'Type', 'Flight', 'Cond.', 'Keep/Sell', 'Paid', 'Where', 'Random'])
    expect(m).toEqual({
      Disc: 'mold', Brand: 'manufacturer', Plastic: 'plastic', 'Wt (g)': 'weight_g', Colour: 'color', Type: 'type',
      Flight: 'flight', 'Cond.': 'condition', 'Keep/Sell': 'intent', Paid: 'price_paid', Where: 'location', Random: 'ignore',
    })
  })

  it('never maps two columns to the same field', () => {
    const m = guessMapping(['Mold', 'Name'])
    expect(m).toEqual({ Mold: 'mold', Name: 'ignore' })
  })
})

describe('value parsers', () => {
  it.each([
    ['Putter', 'putter'], ['P&A', 'other'], ['putt & approach', 'putter'], ['Mid', 'midrange'],
    ['Fairway driver', 'fairway'], ['Distance Driver', 'distance'], ['Driver', 'distance'], ['', null],
  ])('type %s', (raw, want) => expect(parseType(raw)).toBe(want))

  it.each([
    ['New', 'new'], ['Like New', 'like_new'], ['10', 'new'], ['9/10', 'like_new'], ['8', 'good'], ['6', 'fair'],
    ['used', 'fair'], ['beat in', 'beat_in'], ['2', 'ruined'], ['???', null],
  ])('condition %s', (raw, want) => expect(parseCondition(raw)).toBe(want))

  it.each([
    ['Keep', 'keeper'], ['Bag', 'keeper'], ['Sell', 'flip'], ['FLIP', 'flip'], ['for sale', 'flip'], ['', null],
  ])('intent %s', (raw, want) => expect(parseIntent(raw)).toBe(want))

  it('weights', () => {
    expect(parseWeight('175').value).toBe(175)
    expect(parseWeight('175g').value).toBe(175)
    expect(parseWeight('173-175')).toEqual({ value: 173, warning: 'Weight range "173-175", used 173' })
    expect(parseWeight('heavy').value).toBeNull()
    expect(parseWeight('250').value).toBeNull()
  })

  it('combined flight numbers', () => {
    expect(parseFlightCombined('12/5/-1/3')).toEqual({ speed: 12, glide: 5, turn: -1, fade: 3 })
    expect(parseFlightCombined('12 | 5 | -1 | 3')).toEqual({ speed: 12, glide: 5, turn: -1, fade: 3 })
    expect(parseFlightCombined('5 4 -0.5 1')).toEqual({ speed: 5, glide: 4, turn: -0.5, fade: 1 })
    expect(parseFlightCombined('12/5/-1')).toBeNull()
  })

  it('dates', () => {
    expect(parseDate('2024-06-01').value).toBe('2024-06-01')
    expect(parseDate('6/1/2024').value).toBe('2024-06-01')
    expect(parseDate('6/1/24').value).toBe('2024-06-01')
    expect(parseDate('2023')).toEqual({ value: '2023-01-01', warning: 'Only a year given, used Jan 1, 2023' })
    expect(parseDate('2/30/2024').value).toBeNull()
    expect(parseDate('').value).toBeNull()
  })
})

describe('parseRow', () => {
  const mapping = guessMapping(['Mold', 'Brand', 'Weight', 'Color', 'Paid', 'Location', 'Tags', 'Keeper or flip'])

  it('builds a draft, fills flight numbers from the catalog, keeps price and location aside', () => {
    const r = parseRow(
      { Mold: 'destroyer', Brand: 'Innova', Weight: '175g', Color: 'Red', Paid: '$18.50', Location: 'Shelf A', Tags: 'glow; first run', 'Keeper or flip': 'sell' },
      mapping,
      0,
      index,
    )
    expect(r.errors).toEqual([])
    expect(r.draft).toMatchObject({
      mold: 'destroyer', manufacturer: 'Innova', weight_g: 175, color: 'Red', color_hex: '#d94040',
      type: 'distance', speed: 12, glide: 5, turn: -1, fade: 3, intent: 'flip', tags: ['glow', 'first run'],
    })
    expect(r.pricePaidCents).toBe(1850)
    expect(r.locationName).toBe('Shelf A')
    expect(r.warnings).toContain('Filled type and flight numbers from the mold catalog')
  })

  it('keeps numbers he typed instead of the catalog', () => {
    const m = guessMapping(['Mold', 'Speed', 'Glide', 'Turn', 'Fade'])
    const r = parseRow({ Mold: 'Buzzz', Speed: '5', Glide: '4', Turn: '-2', Fade: '1' }, m, 0, index)
    expect(r.draft?.turn).toBe(-2)
  })

  it('fills the brand when the mold is unique in the catalog', () => {
    const r = parseRow({ Mold: 'Buzzz' }, guessMapping(['Mold']), 0, index)
    expect(r.draft?.manufacturer).toBe('Discraft')
  })

  it('guesses the type from speed for unknown molds', () => {
    const r = parseRow({ Mold: 'Shop Special', Flight: '8/5/-2/1' }, guessMapping(['Mold', 'Flight']), 0, index)
    expect(r.draft?.type).toBe('fairway')
    expect(r.warnings).toContain('Type guessed as fairway from speed 8')
  })

  it('rejects rows with no mold or brand and skips blank rows', () => {
    const rows = parseAll([{ Mold: '', Brand: '', Weight: '170' }, { Mold: '', Brand: '' }], guessMapping(['Mold', 'Brand', 'Weight']), index)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.errors).toEqual(['No mold or brand'])
    expect(rows[0]!.draft).toBeNull()
  })

  it('handles 100 messy rows from a pasted sheet', () => {
    const lines = ['Disc\tBrand\tPlastic\tWeight\tFlight\tCondition\tPaid']
    for (let i = 0; i < 100; i++) lines.push(`Zone\tDiscraft\tESP\t${170 + (i % 7)}\t4/3/0/3\t${(i % 10) + 1}\t${i % 3 === 0 ? '' : '$12'}`)
    const parsed = Papa.parse<Record<string, string>>(lines.join('\n'), { header: true, skipEmptyLines: 'greedy', delimiter: '' })
    const rows = parseAll(parsed.data, guessMapping(parsed.meta.fields!), index)
    expect(rows).toHaveLength(100)
    expect(rows.every((r) => r.draft && r.errors.length === 0)).toBe(true)
    expect(rows.filter((r) => r.pricePaidCents === 1200)).toHaveLength(66)
  })
})

describe('collection CSV export round trip', () => {
  it('exports headers the importer maps back without changes', () => {
    const mapping = guessMapping([...COLLECTION_HEADERS])
    expect(Object.values(mapping).filter((f) => f === 'ignore')).toEqual([])
  })

  it('a disc survives export then import', () => {
    const loc: Location = { ...draft('locations', { name: 'Shelf A', kind: 'shelf' }), household_id: 'h', created_at: '', updated_at: '', deleted_at: null, version: 1 }
    const d = {
      ...draft('discs', {
        mold: 'Hex', manufacturer: 'MVP', plastic: 'Neutron', weight_g: 175, color: 'Teal', color_hex: '#2bb3a6', type: 'midrange',
        speed: 5, glide: 5, turn: -1, fade: 1, condition: 'like_new', intent: 'flip', status: 'listed', location_id: loc.id,
        tags: ['glow', 'stock'], stamp: 'Eagle McMahon', is_special: true, special_notes: 'First run', estimated_value_cents: 2450,
        acquired_on: '2025-04-12', acquired_source_name: 'Local shop', acquired_new: true, notes: 'Great flex shot',
      }),
      household_id: 'h', created_at: '', updated_at: '', deleted_at: null, version: 1,
    } as Disc
    const csv = Papa.unparse({ fields: [...COLLECTION_HEADERS], data: collectionRows([d], [loc]) })
    const parsed = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: 'greedy' })
    const [row] = parseAll(parsed.data, guessMapping(parsed.meta.fields!), index)
    expect(row!.errors).toEqual([])
    expect(row!.locationName).toBe('Shelf A')
    const { id: _a, ...got } = row!.draft!
    const { id: _b, location_id: _c, household_id: _h, created_at: _ca, updated_at: _u, deleted_at: _d, version: _v, ...want } = d
    void [_a, _b, _c, _h, _ca, _u, _d, _v]
    expect(got).toEqual({ ...want, location_id: null })
  })
})

describe('mold suggestions', () => {
  const mk = (p: Partial<Disc>): Disc => ({ ...draft('discs', p), household_id: 'h', created_at: '', updated_at: '2026-01-01', deleted_at: null, version: 1 }) as Disc

  it('ranks prefix matches and owned molds first', () => {
    const idx = buildMoldIndex({ discs: [mk({ mold: 'Teebird3', manufacturer: 'Innova' }), mk({ mold: 'Teebird3', manufacturer: 'Innova' })] })
    const s = suggestMolds(idx, 'tee')
    expect(s[0]!.mold).toBe('Teebird3')
    expect(s[0]!.owned).toBe(2)
    expect(s.map((x) => x.mold)).toContain('Teebird')
  })

  it('matches brand plus mold words', () => {
    expect(suggestMolds(index, 'innova dest')[0]!.mold).toBe('Destroyer')
    expect(suggestMolds(index, 'buzzz ss')[0]!.mold).toBe('Buzzz SS')
  })

  it('learns molds that only exist in his collection, and custom molds win', () => {
    const idx = buildMoldIndex({
      discs: [mk({ mold: 'Mystery Mold', manufacturer: 'Garage Co', type: 'fairway', speed: 8 })],
      custom: [{ ...mk({}), manufacturer: 'Innova', mold: 'Destroyer', type: 'distance', speed: 12, glide: 4, turn: 0, fade: 4 } as never],
    })
    expect(suggestMolds(idx, 'myst')[0]).toMatchObject({ mold: 'Mystery Mold', source: 'yours', speed: 8 })
    expect(findMold(idx, 'innova', 'destroyer')).toMatchObject({ source: 'custom', glide: 4 })
  })
})

describe('singleDiscBuy', () => {
  it('links the whole amount to the disc', () => {
    const { tx, link } = singleDiscBuy('disc-1', 1999, { date: '2025-01-02' })
    expect(tx).toMatchObject({ type: 'buy', amount_cents: 1999, occurred_on: '2025-01-02' })
    expect(link).toMatchObject({ transaction_id: tx.id, disc_id: 'disc-1', direction: 'in', allocated_cents: 1999 })
    expect(() => singleDiscBuy('d', 12.5)).toThrow()
  })
})

describe('guessLocationKind', () => {
  it.each([
    ['Car', 'car'], ['Truck bed', 'car'], ['Tournament bag', 'bag'], ['Shelf A', 'shelf'], ['Bin 3', 'storage'],
    ['Garage', 'storage'], ['Shipped', 'shipped'], ['Basement', 'other'], ['Cardboard', 'other'],
  ])('%s -> %s', (name, kind) => expect(guessLocationKind(name)).toBe(kind))
})
