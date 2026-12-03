import { describe, expect, it } from 'vitest'
import { brandKey, brandOptions, filterOptions, listedBrand, plasticFits, plasticOptions } from './brandSuggest'
import { BRANDS } from './brands'
import { CATALOG } from './molds'
import { buildMoldIndex, findMold } from './suggest'

describe('the supplied brand list', () => {
  it('has all 18 brands, each with plastics and no repeats', () => {
    expect(BRANDS).toHaveLength(18)
    expect(new Set(BRANDS.map((b) => brandKey(b.name))).size).toBe(18)
    for (const b of BRANDS) {
      expect(b.plastics.length, b.name).toBeGreaterThan(0)
      expect(new Set(b.plastics.map((p) => p.toLowerCase())).size, b.name).toBe(b.plastics.length)
    }
  })

  it('spells every mold-list brand the same way, so there are no doubles', () => {
    const unlisted = [...new Set(CATALOG.map((m) => m.manufacturer))].filter((m) => listedBrand(m) !== m)
    expect(unlisted).toEqual(['Gateway']) // not in the supplied list
  })
})

describe('brand and plastic suggestions', () => {
  const discs = [
    { manufacturer: 'Innova', plastic: 'Star' },
    { manufacturer: 'innova', plastic: 'star' },
    { manufacturer: 'Discraft', plastic: 'ESP' },
    { manufacturer: 'Garage Co', plastic: 'Mystery Goo' },
  ]

  it('lists brands, most used first, with his own additions', () => {
    const o = brandOptions(discs)
    expect(o[0]).toEqual({ value: 'Innova', count: 2 })
    expect(o.map((x) => x.value)).toContain('Garage Co')
    expect(o.filter((x) => brandKey(x.value) === 'westside')).toHaveLength(1)
  })

  it('narrows plastics to the chosen brand, whatever the spelling of its name', () => {
    const innova = plasticOptions('Innova', discs).map((x) => x.value)
    expect(innova[0]).toBe('Star')
    expect(innova).toContain('Halo Star')
    expect(innova).not.toContain('ESP')
    expect(plasticOptions('Westside', []).map((x) => x.value)).toContain('Tournament Rill')
    expect(plasticOptions('latitude64', []).map((x) => x.value)).toContain('Royal Sense')
  })

  it('offers only what he has used for a brand not on the list', () => {
    expect(plasticOptions('Garage Co', discs)).toEqual([{ value: 'Mystery Goo', count: 1 }])
    expect(plasticOptions('Never Heard Of It', discs)).toEqual([])
  })

  it('with no brand, offers everything', () => {
    const all = plasticOptions('', discs).map((x) => x.value)
    expect(all).toContain('Neutron')
    expect(all).toContain('Mystery Goo')
  })

  it('filters as he types', () => {
    const d = plasticOptions('Discraft', [])
    expect(filterOptions(d, 'es').map((x) => x.value).slice(0, 2)).toEqual(['ESP', 'ESP FLX'])
    expect(filterOptions(d, 'ti').map((x) => x.value)).toContain('Titanium (Ti)')
    expect(filterOptions(d, 'flx').map((x) => x.value)).toContain('Z FLX')
    expect(filterOptions(plasticOptions('Lone Star Discs', []), "founder's").map((x) => x.value)).toEqual(['Founder’s'])
    expect(filterOptions(plasticOptions('Innova', []), 'gstar')[0]!.value).toBe('GStar')
    expect(filterOptions(d, 'zzzz')).toEqual([])
    expect(filterOptions(brandOptions([]), 'west')[0]!.value).toBe('Westside Discs')
  })

  it('drops a plastic only when it clearly belongs to another brand', () => {
    expect(plasticFits('MVP', 'Star', [])).toBe(false)
    expect(plasticFits('Axiom', 'neutron', [])).toBe(true)
    expect(plasticFits('Innova', 'Garage Swirl', [])).toBe(true)
    expect(plasticFits('Innova', 'Mystery Goo', discs)).toBe(false) // he uses it on another brand
    expect(plasticFits('Gateway', 'Star', [])).toBe(false)
    expect(plasticFits('', 'Star', [])).toBe(true)
  })

  it('mold lookup treats "Westside" and "Westside Discs" as the same maker', () => {
    const index = buildMoldIndex({})
    expect(findMold(index, 'Westside', 'King')?.manufacturer).toBe('Westside Discs')
    expect(findMold(index, 'Westside Discs', 'Harp')?.type).toBe('putter')
  })
})
