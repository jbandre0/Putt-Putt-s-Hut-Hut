import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { createContext, useContext, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useRows } from '../../data/hooks'
import { discSubtitle, discTitle, flightLabel, searchText, TYPE_LABEL } from '../../domain/discs'
import {
  activeFilterCount,
  countByType,
  facets as getFacets,
  matchesFilters,
  normalizeFilters,
  SORT_LABELS,
  sortDiscs,
  type DiscSort,
  type SortKey,
} from '../../domain/filters'
import { DISC_TYPES, type Disc, type DiscType } from '../../domain/types'
import { EmptyState } from '../../ui/EmptyState'
import { Icon } from '../../ui/Icon'
import { DiscVisual } from '../../ui/Photo'
import { setCollectionState, useCollectionState, type ViewMode } from './collectionState'
import { FilterSheet } from './FilterSheet'
import { FlightChart } from '../../ui/FlightChart'
import { BulkBar } from './BulkBar'
import { Sheet } from '../../ui/Sheet'
import { DEFAULT_FILTERS } from '../../domain/filters'

const ROW_H = 68
const CARD_TEXT_H = 84
const GAP = 12

function StatusChip({ d }: { d: Disc }) {
  if (d.status === 'listed') return <span className="chip chip-listed">Listed</span>
  if (d.status !== 'owned') return <span className="chip">{d.status[0]!.toUpperCase() + d.status.slice(1)}</span>
  return d.intent === 'keeper' ? <span className="chip chip-keeper">Keeper</span> : <span className="chip chip-flip">Flip</span>
}

interface Selection {
  selecting: boolean
  selected: ReadonlySet<string>
  toggle: (id: string) => void
}
const SelectionContext = createContext<Selection>({ selecting: false, selected: new Set(), toggle: () => undefined })

/** A link to the disc, or a toggle while selecting. */
function Item({ d, className, style, children }: { d: Disc; className: string; style?: CSSProperties; children: ReactNode }) {
  const sel = useContext(SelectionContext)
  if (!sel.selecting) {
    return (
      <Link to={`/collection/${d.id}`} className={className} style={style}>
        {children}
      </Link>
    )
  }
  const on = sel.selected.has(d.id)
  return (
    <button type="button" className={`${className} selectable`} style={style} aria-pressed={on} onClick={() => sel.toggle(d.id)}>
      <span className={`select-check ${on ? 'on' : ''}`} aria-hidden>
        {on ? '✓' : ''}
      </span>
      {children}
    </button>
  )
}

function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

function columnsFor(width: number): number {
  if (width < 520) return 2
  if (width < 780) return 3
  if (width < 1020) return 4
  return 5
}

function DiscList({ rows, baggedIds }: { rows: Disc[]; baggedIds: Set<string> }) {
  const listRef = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  useLayoutEffect(() => setOffset(listRef.current?.offsetTop ?? 0), [])
  const virt = useWindowVirtualizer({ count: rows.length, estimateSize: () => ROW_H, overscan: 10, scrollMargin: offset })
  return (
    <div ref={listRef} className="disc-list" style={{ height: virt.getTotalSize(), position: 'relative' }}>
      {virt.getVirtualItems().map((v) => {
        const d = rows[v.index]!
        return (
          <Item
            key={d.id}
            d={d}
            className="disc-row"
            style={{ top: 0, height: ROW_H, transform: `translateY(${v.start - virt.options.scrollMargin}px)` }}
          >
            <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a' }} aria-hidden />
            <span className="disc-main">
              <span className="disc-title">
                {discTitle(d)}
                {baggedIds.has(d.id) && <Icon name="bag" size={14} label="In a bag" />}
              </span>
              <span className="disc-sub">{discSubtitle(d)}</span>
            </span>
            <span className="disc-side">
              <StatusChip d={d} />
              <span className="flight" aria-label="Flight numbers">
                {flightLabel(d)}
              </span>
            </span>
          </Item>
        )
      })}
    </div>
  )
}

function DiscGrid({ rows, baggedIds }: { rows: Disc[]; baggedIds: Set<string> }) {
  const gridRef = useRef<HTMLDivElement>(null)
  const width = useWidth(gridRef)
  const cols = columnsFor(width)
  const cardW = width ? (width - GAP * (cols - 1)) / cols : 160
  const rowH = cardW + CARD_TEXT_H + GAP
  const rowCount = Math.ceil(rows.length / cols)
  const [offset, setOffset] = useState(0)
  useLayoutEffect(() => setOffset(gridRef.current?.offsetTop ?? 0), [])
  const virt = useWindowVirtualizer({ count: rowCount, estimateSize: () => rowH, overscan: 4, scrollMargin: offset })
  // Row height depends on width, so re-measure when it changes.
  useLayoutEffect(() => virt.measure(), [rowH, virt])

  return (
    <div ref={gridRef} style={{ height: virt.getTotalSize(), position: 'relative' }}>
      {virt.getVirtualItems().map((v) => (
        <div
          key={v.key}
          className="grid-row"
          style={{
            transform: `translateY(${v.start - virt.options.scrollMargin}px)`,
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gap: GAP,
            height: rowH - GAP,
          }}
        >
          {rows.slice(v.index * cols, v.index * cols + cols).map((d) => (
            <Item key={d.id} d={d} className="disc-card">
              <div className="disc-card-media" style={{ height: cardW }}>
                <DiscVisual disc={d} />
                <span className="card-swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a' }} aria-hidden />
                {baggedIds.has(d.id) && (
                  <span className="card-bag" title="In a bag">
                    <Icon name="bag" size={14} label="In a bag" />
                  </span>
                )}
              </div>
              <div className="disc-card-text">
                <span className="disc-title">{discTitle(d)}</span>
                <span className="disc-sub">{discSubtitle(d)}</span>
                <span className="row" style={{ gap: 6, justifyContent: 'space-between' }}>
                  <StatusChip d={d} />
                  <span className="flight">{flightLabel(d)}</span>
                </span>
              </div>
            </Item>
          ))}
        </div>
      ))}
    </div>
  )
}

export function Collection() {
  const { data, isLoading, error } = useRows('discs')
  const slots = useRows('bag_slots')
  const savedViews = useRows('saved_views')
  const canWrite = useCanWrite()
  const { filters, sort, view, activeViewId } = useCollectionState()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const navigate = useNavigate()
  const q = useDeferredValue(filters.q)

  const baggedIds = useMemo(() => new Set((slots.data ?? []).map((s) => s.disc_id)), [slots.data])
  const ctx = useMemo(() => ({ baggedIds }), [baggedIds])
  const indexed = useMemo(() => (data ?? []).map((d) => ({ d, text: searchText(d) })), [data])
  const facets = useMemo(() => getFacets(data ?? []), [data])

  // Everything except the type chips, so chip counts reflect other filters.
  const beforeType = useMemo(() => {
    const f = { ...filters, q, types: [] as DiscType[] }
    return indexed.filter((x) => matchesFilters(x.d, f, ctx, x.text)).map((x) => x.d)
  }, [indexed, filters, q, ctx])
  const typeCounts = useMemo(() => countByType(beforeType), [beforeType])
  const rows = useMemo(() => {
    const typed = filters.types.length ? beforeType.filter((d) => d.type && filters.types.includes(d.type)) : beforeType
    return sortDiscs(typed, sort)
  }, [beforeType, filters.types, sort])

  const inHut = useMemo(() => (data ?? []).filter((d) => d.status === 'owned' || d.status === 'listed'), [data])
  const moldCount = useMemo(() => new Set(inHut.map((d) => d.mold?.toLowerCase())).size, [inHut])
  const nActive = activeFilterCount(filters)
  const views = (savedViews.data ?? []).filter((v) => v.scope === 'collection')
  const drafts = useMemo(() => (data ?? []).filter((d) => d.is_draft).length, [data])
  const selection = useMemo<Selection>(
    () => ({
      selecting,
      selected,
      toggle: (id) =>
        setSelected((cur) => {
          const next = new Set(cur)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        }),
    }),
    [selecting, selected],
  )
  const selectedDiscs = useMemo(() => rows.filter((d) => selected.has(d.id)), [rows, selected])
  const stopSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
  }

  const setType = (t: DiscType | 'all') =>
    setCollectionState({ filters: { ...filters, types: t === 'all' ? [] : filters.types.length === 1 && filters.types[0] === t ? [] : [t] }, activeViewId: null })

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Collection</h1>
          <p>
            {isLoading ? 'Counting discs...' : `${inHut.length} discs in the hut · ${moldCount} molds`}
            {!isLoading && inHut.length > 0 && (
              <>
                {' · '}
                <Link to="/collection/stats">Stats</Link>
              </>
            )}
          </p>
        </div>
        {canWrite && (
          <button type="button" className="btn btn-primary" aria-label="Add discs" onClick={() => setAddOpen(true)}>
            <Icon name="plus" size={20} />
            <span className="hide-sm">Add discs</span>
          </button>
        )}
      </header>

      {error && <p className="error">Couldn't load discs: {String(error.message)}</p>}

      {!isLoading && (data ?? []).length === 0 ? (
        <EmptyState
          icon="disc"
          title="No discs yet"
          action={
            canWrite ? (
              <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
                Add the first discs
              </button>
            ) : undefined
          }
        >
          The shelves are bare and the chains are lonely.
        </EmptyState>
      ) : (
        <>
          {drafts > 0 && !filters.drafts && (
            <button
              type="button"
              className="notice notice-btn"
              onClick={() => setCollectionState({ filters: { ...DEFAULT_FILTERS, drafts: true }, activeViewId: null })}
            >
              {drafts} draft{drafts === 1 ? '' : 's'} from photos waiting for details. <strong>Show them</strong>
            </button>
          )}
          <div className="toolbar">
            <label className="search">
              <span className="visually-hidden">Search discs</span>
              <Icon name="search" size={18} />
              <input
                className="input"
                type="search"
                placeholder="Search mold, brand, plastic, color..."
                value={filters.q}
                onChange={(e) => setCollectionState({ filters: { ...filters, q: e.target.value } })}
                autoComplete="off"
                enterKeyHint="search"
              />
            </label>
            <button type="button" className="btn icon-btn" onClick={() => setSheetOpen(true)} aria-label={`Filters${nActive ? `, ${nActive} active` : ''}`}>
              <Icon name="filter" size={20} />
              {nActive > 0 && <span className="badge">{nActive}</span>}
            </button>
            <div className="segmented" role="group" aria-label="View">
              {(['grid', 'list', 'chart'] as ViewMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={view === m}
                  aria-label={m === 'grid' ? 'Grid view' : m === 'list' ? 'List view' : 'Flight chart view'}
                  onClick={() => setCollectionState({ view: m })}
                >
                  <Icon name={m === 'grid' ? 'grid' : m === 'list' ? 'list' : 'chart'} size={18} />
                </button>
              ))}
            </div>
          </div>

          <div className="chip-row scroll" role="group" aria-label="Disc type">
            <button type="button" className="filter-chip" aria-pressed={filters.types.length === 0} onClick={() => setType('all')}>
              All <span className="count">{typeCounts.all}</span>
            </button>
            {DISC_TYPES.filter((t) => t !== 'other' || typeCounts.other > 0).map((t) => (
              <button key={t} type="button" className="filter-chip" aria-pressed={filters.types.includes(t)} onClick={() => setType(t)}>
                {TYPE_LABEL[t]} <span className="count">{typeCounts[t]}</span>
              </button>
            ))}
          </div>

          {views.length > 0 && (
            <div className="chip-row scroll" role="group" aria-label="Saved views">
              {views.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="filter-chip view-chip"
                  aria-pressed={activeViewId === v.id}
                  onClick={() => {
                    if (activeViewId === v.id) {
                      setCollectionState({ filters: normalizeFilters({ q: filters.q }), activeViewId: null })
                      return
                    }
                    const saved = v.filters as { filters?: unknown; sort?: DiscSort; view?: ViewMode }
                    setCollectionState({ filters: normalizeFilters(saved.filters), sort: saved.sort ?? sort, view: saved.view ?? view, activeViewId: v.id })
                  }}
                >
                  <Icon name="stack" size={14} /> {v.name}
                </button>
              ))}
            </div>
          )}

          <div className="list-meta">
            <span className="muted" aria-live="polite">
              {rows.length} {rows.length === 1 ? 'disc' : 'discs'}
              {nActive > 0 && (
                <button type="button" className="link-btn" onClick={() => setCollectionState({ filters: normalizeFilters({ q: filters.q, types: filters.types }), activeViewId: null })}>
                  Clear filters
                </button>
              )}
            </span>
            {canWrite && (
              <button type="button" className="btn icon-btn sm" onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
                {selecting ? 'Done' : 'Select'}
              </button>
            )}
            <label className="sort">
              <span className="visually-hidden">Sort by</span>
              <select
                className="select select-sm"
                value={sort.key}
                onChange={(e) => setCollectionState({ sort: { ...sort, key: e.target.value as SortKey } })}
              >
                {Object.entries(SORT_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn icon-btn sm"
                aria-label={sort.dir === 'asc' ? 'Ascending, tap for descending' : 'Descending, tap for ascending'}
                onClick={() => setCollectionState({ sort: { ...sort, dir: sort.dir === 'asc' ? 'desc' : 'asc' } })}
              >
                {sort.dir === 'asc' ? '↑' : '↓'}
              </button>
            </label>
          </div>

          {rows.length === 0 ? (
            <EmptyState icon="search" title="Nothing matches">
              No disc fits all of that. Loosen a filter or two.
            </EmptyState>
          ) : (
            <SelectionContext.Provider value={selection}>
              {view === 'grid' ? (
                <DiscGrid rows={rows} baggedIds={baggedIds} />
              ) : view === 'list' ? (
                <DiscList rows={rows} baggedIds={baggedIds} />
              ) : (
                <div className="card">
                  <FlightChart discs={rows} mode="collection" onSelect={(d) => navigate(`/collection/${d.id}`)} />
                  <p className="hint">Every dot is a disc in the current filter. Tap one to open it. Filter by type or brand to zoom in.</p>
                </div>
              )}
            </SelectionContext.Provider>
          )}
          {selecting && (
            <BulkBar
              selected={selectedDiscs}
              visible={rows.length}
              onSelectAll={() => setSelected(new Set(rows.map((d) => d.id)))}
              onClear={() => setSelected(new Set())}
              onDone={stopSelecting}
            />
          )}
        </>
      )}

      <Sheet open={addOpen} title="Add discs" onClose={() => setAddOpen(false)}>
        <div className="more-list">
          {[
            ['/collection/quick', 'Quick add', 'Fastest. Remembers brand, plastic and location.', 'plus'],
            ['/collection/photos', 'From photos', 'Each photo becomes a draft to finish later.', 'grid'],
            ['/collection/import', 'Import a spreadsheet', 'CSV file or paste from a sheet.', 'list'],
            ['/collection/new', 'Full form', 'Every field at once.', 'disc'],
          ].map(([to, title, desc, icon]) => (
            <a
              key={to}
              href={`#${to}`}
              onClick={(e) => {
                e.preventDefault()
                setAddOpen(false)
                navigate(to!)
              }}
            >
              <Icon name={icon as 'plus'} />
              <span>
                <span style={{ display: 'block' }}>{title}</span>
                <span className="faint" style={{ fontWeight: 500, fontSize: '0.85rem' }}>
                  {desc}
                </span>
              </span>
            </a>
          ))}
        </div>
      </Sheet>

      <FilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)} filters={filters} sort={sort} view={view} facets={facets} />
    </div>
  )
}
