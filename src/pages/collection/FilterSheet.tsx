import { useState } from 'react'
import { useRows } from '../../data/hooks'
import { useSoftDelete, useUpsert } from '../../data/mutations'
import { draft } from '../../domain/defaults'
import { CONDITION_LABEL, STATUS_LABEL } from '../../domain/discs'
import { activeFilterCount, DEFAULT_FILTERS, normalizeFilters, type DiscFilters, type DiscSort } from '../../domain/filters'
import { CONDITIONS, DISC_STATUSES } from '../../domain/types'
import { Segmented } from '../../ui/Form'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'
import { setCollectionState, type ViewMode } from './collectionState'

function ChipPicker<T extends string>({
  label,
  options,
  selected,
  onChange,
}: {
  label: string
  options: Array<{ value: T; label: string }>
  selected: T[]
  onChange: (v: T[]) => void
}) {
  if (options.length === 0) return null
  return (
    <fieldset className="chip-picker">
      <legend>{label}</legend>
      <div className="chip-row wrap">
        {options.map((o) => {
          const on = selected.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              className="filter-chip"
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((x) => x !== o.value) : [...selected, o.value])}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function FilterSheet({
  open,
  onClose,
  filters,
  sort,
  view,
  facets,
}: {
  open: boolean
  onClose: () => void
  filters: DiscFilters
  sort: DiscSort
  view: ViewMode
  facets: { manufacturers: string[]; plastics: string[]; colors: string[]; tags: string[] }
}) {
  const locations = useRows('locations')
  const savedViews = useRows('saved_views')
  const saveView = useUpsert('saved_views')
  const delView = useSoftDelete('saved_views')
  const toast = useToast()
  const [viewName, setViewName] = useState('')
  const set = (patch: Partial<DiscFilters>) => setCollectionState({ filters: { ...filters, ...patch }, activeViewId: null })
  const opts = (xs: string[]) => xs.map((x) => ({ value: x, label: x }))
  const views = (savedViews.data ?? []).filter((v) => v.scope === 'collection').sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))

  return (
    <Sheet
      open={open}
      title="Filters"
      onClose={onClose}
      footer={
        <div className="row">
          <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setCollectionState({ filters: { ...DEFAULT_FILTERS, q: filters.q }, activeViewId: null })}>
            Clear all
          </button>
          <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={onClose}>
            Show discs
          </button>
        </div>
      }
    >
      <div className="stack">
        <div className="field">
          <label>Keeper or flip</label>
          <Segmented
            label="Keeper or flip"
            value={filters.intent ?? 'any'}
            options={[
              { value: 'any', label: 'Both' },
              { value: 'keeper', label: 'Keepers' },
              { value: 'flip', label: 'Flips' },
            ]}
            onChange={(x) => set({ intent: x === 'any' ? null : x })}
          />
        </div>

        <ChipPicker
          label="Status (none picked = in the hut)"
          options={DISC_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s]! }))}
          selected={filters.statuses}
          onChange={(statuses) => set({ statuses })}
        />
        <ChipPicker label="Brand" options={opts(facets.manufacturers)} selected={filters.manufacturers} onChange={(manufacturers) => set({ manufacturers })} />
        <ChipPicker label="Plastic" options={opts(facets.plastics)} selected={filters.plastics} onChange={(plastics) => set({ plastics })} />
        <ChipPicker label="Color" options={opts(facets.colors)} selected={filters.colors} onChange={(colors) => set({ colors })} />
        <ChipPicker
          label="Condition"
          options={CONDITIONS.map((c) => ({ value: c, label: CONDITION_LABEL[c]! }))}
          selected={filters.conditions}
          onChange={(conditions) => set({ conditions })}
        />
        <ChipPicker
          label="Location"
          options={[
            ...(locations.data ?? []).map((l) => ({ value: l.id, label: l.name })),
            { value: 'none', label: 'No location' },
          ]}
          selected={filters.locationIds}
          onChange={(locationIds) => set({ locationIds })}
        />
        <ChipPicker label="Tags (must have all)" options={opts(facets.tags)} selected={filters.tags} onChange={(tags) => set({ tags })} />

        <div className="field">
          <label>In a bag</label>
          <Segmented
            label="In a bag"
            value={filters.inBag ?? 'any'}
            options={[
              { value: 'any', label: 'Any' },
              { value: 'yes', label: 'Bagged' },
              { value: 'no', label: 'Not bagged' },
            ]}
            onChange={(x) => set({ inBag: x === 'any' ? null : x })}
          />
        </div>
        <div className="field">
          <label>Special and drafts</label>
          <div className="chip-row wrap">
            <button type="button" className="filter-chip" aria-pressed={filters.special === true} onClick={() => set({ special: filters.special ? null : true })}>
              Special only
            </button>
            <button type="button" className="filter-chip" aria-pressed={filters.drafts === true} onClick={() => set({ drafts: filters.drafts ? null : true })}>
              Drafts only
            </button>
          </div>
        </div>
        <div className="field">
          <label>Weight (grams)</label>
          <div className="row">
            <input
              className="input"
              type="number"
              inputMode="numeric"
              placeholder="Min"
              aria-label="Minimum weight"
              value={filters.weightMin ?? ''}
              onChange={(e) => set({ weightMin: e.target.value === '' ? null : Number(e.target.value) })}
            />
            <span className="faint">to</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              placeholder="Max"
              aria-label="Maximum weight"
              value={filters.weightMax ?? ''}
              onChange={(e) => set({ weightMax: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
        </div>

        <fieldset className="chip-picker">
          <legend>Saved views</legend>
          {views.length === 0 && <p className="faint">Save a set of filters to get back to it in one tap.</p>}
          {views.map((v) => (
            <div key={v.id} className="settings-row">
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  const saved = v.filters as { filters?: unknown; sort?: DiscSort; view?: ViewMode }
                  setCollectionState({
                    filters: normalizeFilters(saved.filters),
                    sort: saved.sort ?? sort,
                    view: saved.view ?? view,
                    activeViewId: v.id,
                  })
                  onClose()
                }}
              >
                {v.name}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  const undo = await delView.mutateAsync([v.id])
                  toast({ text: `View "${v.name}" deleted.`, action: { label: 'Undo', run: undo } })
                }}
              >
                Delete
              </button>
            </div>
          ))}
          <div className="row" style={{ marginTop: 8 }}>
            <input className="input" placeholder="Name this view" value={viewName} onChange={(e) => setViewName(e.target.value)} aria-label="New view name" />
            <button
              type="button"
              className="btn"
              disabled={!viewName.trim() || (activeFilterCount(filters) === 0 && filters.types.length === 0 && !filters.q)}
              onClick={async () => {
                const [row] = await saveView.mutateAsync(
                  draft('saved_views', { name: viewName.trim(), scope: 'collection', filters: { filters, sort, view } }),
                )
                setViewName('')
                setCollectionState({ activeViewId: row!.id })
                toast({ text: 'View saved.' })
              }}
            >
              Save
            </button>
          </div>
        </fieldset>
      </div>
    </Sheet>
  )
}
