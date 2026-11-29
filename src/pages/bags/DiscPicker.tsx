// Tap-to-add picker for building a bag fast. Multi-select, search, type
// chips, and a capacity counter.
import { useMemo, useState } from 'react'
import { useRows } from '../../data/hooks'
import { discSubtitle, discTitle, flightLabel, inCollection, searchText, TYPE_LABEL } from '../../domain/discs'
import { bagOrder } from '../../domain/bags/analysis'
import { DISC_TYPES, type Bag, type DiscType } from '../../domain/types'
import { Sheet } from '../../ui/Sheet'

export function DiscPicker({
  open,
  bag,
  inBag,
  onClose,
  onAdd,
}: {
  open: boolean
  bag: Bag
  inBag: Set<string>
  onClose: () => void
  onAdd: (ids: string[]) => Promise<void>
}) {
  const discs = useRows('discs')
  const bags = useRows('bags')
  const slots = useRows('bag_slots')
  const [q, setQ] = useState('')
  const [type, setType] = useState<DiscType | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const otherBags = useMemo(() => {
    const names = new Map((bags.data ?? []).map((b) => [b.id, b.name]))
    const m = new Map<string, string[]>()
    for (const s of slots.data ?? []) {
      if (s.bag_id === bag.id) continue
      m.set(s.disc_id, [...(m.get(s.disc_id) ?? []), names.get(s.bag_id) ?? 'another bag'])
    }
    return m
  }, [bags.data, slots.data, bag.id])

  const candidates = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return bagOrder(
      (discs.data ?? []).filter(
        (d) =>
          inCollection(d) &&
          !d.is_draft &&
          !inBag.has(d.id) &&
          (!type || d.type === type) &&
          (terms.length === 0 || terms.every((t) => searchText(d).includes(t))),
      ),
    )
  }, [discs.data, inBag, q, type])

  const room = bag.max_slots - inBag.size
  const full = picked.length >= room

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : full ? p : [...p, id]))

  return (
    <Sheet
      open={open}
      title={`Add to ${bag.name}`}
      onClose={() => {
        setPicked([])
        onClose()
      }}
      footer={
        <div className="row">
          <span className="muted" style={{ flex: 1 }}>
            {inBag.size + picked.length} of {bag.max_slots} slots
          </span>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!picked.length || busy}
            onClick={async () => {
              setBusy(true)
              await onAdd(picked)
              setBusy(false)
              setPicked([])
              onClose()
            }}
          >
            Add {picked.length || ''}
          </button>
        </div>
      }
    >
      <div className="stack" style={{ gap: 10 }}>
        <input className="input" type="search" placeholder="Search your discs" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search discs" />
        <div className="chip-row scroll" style={{ margin: 0 }}>
          <button type="button" className="filter-chip" aria-pressed={type == null} onClick={() => setType(null)}>
            All
          </button>
          {DISC_TYPES.filter((t) => t !== 'other').map((t) => (
            <button key={t} type="button" className="filter-chip" aria-pressed={type === t} onClick={() => setType(type === t ? null : t)}>
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        {full && room > 0 && <p className="notice">Bag is full at {bag.max_slots}. Raise the slot count in Edit to add more.</p>}
        {room <= 0 && <p className="notice">This bag is full. Raise the slot count in Edit to add more.</p>}
        <div className="picker-list">
          {candidates.slice(0, 800).map((d) => {
            const on = picked.includes(d.id)
            const elsewhere = otherBags.get(d.id)
            return (
              <button key={d.id} type="button" className="picker-row" aria-pressed={on} onClick={() => toggle(d.id)} disabled={!on && full}>
                <span className={`select-check ${on ? 'on' : ''}`} aria-hidden>
                  {on ? '✓' : ''}
                </span>
                <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 30, height: 30 }} />
                <span className="disc-main">
                  <span className="disc-title">{discTitle(d)}</span>
                  <span className="disc-sub">
                    {discSubtitle(d)}
                    {elsewhere ? ` · in ${elsewhere.join(', ')}` : ''}
                  </span>
                </span>
                <span className="flight">{flightLabel(d)}</span>
              </button>
            )
          })}
          {candidates.length === 0 && <p className="faint">Nothing left to add with these filters.</p>}
          {candidates.length > 800 && <p className="faint">Showing 800. Search to narrow it down.</p>}
        </div>
      </div>
    </Sheet>
  )
}
