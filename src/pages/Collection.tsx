import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useRows } from '../data/hooks'
import { discSubtitle, discTitle, flightLabel, inCollection, searchText } from '../domain/discs'
import type { Disc } from '../domain/types'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'

const ROW_H = 68

function StatusChip({ d }: { d: Disc }) {
  if (d.status === 'listed') return <span className="chip chip-listed">Listed</span>
  if (d.status !== 'owned') return <span className="chip">{d.status[0]!.toUpperCase() + d.status.slice(1)}</span>
  return d.intent === 'keeper' ? <span className="chip chip-keeper">Keeper</span> : <span className="chip chip-flip">Flip</span>
}

export function Collection() {
  const { data, isLoading, error } = useRows('discs')
  const [q, setQ] = useState('')
  const query = useDeferredValue(q.trim().toLowerCase())

  const indexed = useMemo(
    () =>
      (data ?? [])
        .filter(inCollection)
        .sort((a, b) => (a.mold ?? '').localeCompare(b.mold ?? '') || (a.weight_g ?? 0) - (b.weight_g ?? 0))
        .map((d) => ({ d, text: searchText(d) })),
    [data],
  )
  const rows = useMemo(() => {
    if (!query) return indexed.map((x) => x.d)
    const terms = query.split(/\s+/)
    return indexed.filter((x) => terms.every((t) => x.text.includes(t))).map((x) => x.d)
  }, [indexed, query])

  const listRef = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  useLayoutEffect(() => {
    setOffset(listRef.current?.offsetTop ?? 0)
  }, [isLoading])

  const virt = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => ROW_H,
    overscan: 10,
    scrollMargin: offset,
  })

  const uniqueMolds = useMemo(() => new Set(indexed.map((x) => x.d.mold)).size, [indexed])

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Collection</h1>
          <p>
            {isLoading ? 'Counting discs...' : `${indexed.length} discs · ${uniqueMolds} molds`}
          </p>
        </div>
      </header>

      {error && <p className="error">Couldn't load discs: {String(error.message)}</p>}

      {!isLoading && indexed.length === 0 ? (
        <EmptyState icon="disc" title="No discs yet">
          The shelves are bare and the chains are lonely. Adding discs arrives in the next phase.
        </EmptyState>
      ) : (
        <>
          <div className="toolbar">
            <label className="search">
              <span className="visually-hidden">Search discs</span>
              <Icon name="search" size={18} />
              <input
                className="input"
                type="search"
                placeholder="Search mold, brand, plastic, color..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
              />
            </label>
          </div>
          {query && (
            <p className="muted" style={{ marginBottom: 8 }} aria-live="polite">
              {rows.length} match{rows.length === 1 ? '' : 'es'}
            </p>
          )}
          <div ref={listRef} className="disc-list" style={{ height: virt.getTotalSize(), position: 'relative' }}>
            {virt.getVirtualItems().map((v) => {
              const d = rows[v.index]!
              return (
                <Link
                  key={d.id}
                  to={`/collection/${d.id}`}
                  className="disc-row"
                  style={{ top: 0, height: ROW_H, transform: `translateY(${v.start - virt.options.scrollMargin}px)` }}
                >
                  <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a' }} aria-hidden />
                  <span className="disc-main">
                    <span className="disc-title">{discTitle(d)}</span>
                    <span className="disc-sub" style={{ display: 'block' }}>
                      {discSubtitle(d)}
                    </span>
                  </span>
                  <span className="disc-side">
                    <StatusChip d={d} />
                    <span className="flight" aria-label="Flight numbers">
                      {flightLabel(d)}
                    </span>
                  </span>
                </Link>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
