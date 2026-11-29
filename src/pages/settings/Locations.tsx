import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useRows } from '../../data/hooks'
import { useSoftDelete, useUpdate, useUpsert } from '../../data/mutations'
import { draft } from '../../domain/defaults'
import type { Location, LocationKind } from '../../domain/types'
import { EmptyState } from '../../ui/EmptyState'
import { Field } from '../../ui/Form'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'

const KINDS: Array<{ value: LocationKind; label: string }> = [
  { value: 'shelf', label: 'Shelf' },
  { value: 'car', label: 'Car' },
  { value: 'bag', label: 'Bag' },
  { value: 'storage', label: 'Storage' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'other', label: 'Other' },
]
const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.value, k.label])) as Record<LocationKind, string>

function LocationEditor({ loc, onDone }: { loc: Location | 'new'; onDone: () => void }) {
  const save = useUpsert('locations')
  const update = useUpdate('locations')
  const [name, setName] = useState(loc === 'new' ? '' : loc.name)
  const [kind, setKind] = useState<LocationKind>(loc === 'new' ? 'shelf' : loc.kind)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return setError('Give it a name.')
        try {
          if (loc === 'new') await save.mutateAsync(draft('locations', { name: name.trim(), kind }))
          else await update.mutateAsync({ id: loc.id, patch: { name: name.trim(), kind } })
          onDone()
        } catch (err) {
          setError(/duplicate|unique/i.test((err as Error).message) ? 'You already have a location with that name.' : (err as Error).message)
        }
      }}
    >
      <Field label="Name" htmlFor="locname" error={error ?? undefined}>
        <input id="locname" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Garage shelf A" autoFocus />
      </Field>
      <Field label="Kind" htmlFor="lockind">
        <select id="lockind" className="select" value={kind} onChange={(e) => setKind(e.target.value as LocationKind)}>
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </Field>
      <button className="btn btn-primary">{loc === 'new' ? 'Add location' : 'Save'}</button>
    </form>
  )
}

export function Locations() {
  const locations = useRows('locations')
  const discs = useRows('discs')
  const del = useSoftDelete('locations')
  const canWrite = useCanWrite()
  const toast = useToast()
  const [editing, setEditing] = useState<Location | 'new' | null>(null)

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of discs.data ?? []) {
      if (d.location_id && (d.status === 'owned' || d.status === 'listed')) m.set(d.location_id, (m.get(d.location_id) ?? 0) + 1)
    }
    return m
  }, [discs.data])

  const sorted = (locations.data ?? []).slice().sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/settings" className="muted">
            ‹ Settings
          </Link>
          <h1>Locations</h1>
          <p>Shelves, bins, the car. Where every disc lives.</p>
        </div>
        {canWrite && (
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            Add
          </button>
        )}
      </header>

      {sorted.length === 0 ? (
        <EmptyState icon="pin" title="No locations yet">
          Add the shelf, the bin, and the trunk so you can always find a disc.
        </EmptyState>
      ) : (
        <div className="card">
          {sorted.map((l) => {
            const n = counts.get(l.id) ?? 0
            return (
              <div key={l.id} className="settings-row">
                <Link to={`/locations/${l.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                  <div style={{ fontWeight: 700 }}>{l.name}</div>
                  <div className="faint" style={{ fontSize: '0.85rem' }}>
                    {KIND_LABEL[l.kind]} · {n} {n === 1 ? 'disc' : 'discs'}
                  </div>
                </Link>
                {canWrite && (
                  <div className="row">
                    <button type="button" className="btn" onClick={() => setEditing(l)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={async () => {
                        if (n > 0) {
                          toast({ text: `Move the ${n} discs out of ${l.name} first.` })
                          return
                        }
                        const undo = await del.mutateAsync([l.id])
                        toast({ text: `${l.name} removed.`, action: { label: 'Undo', run: undo } })
                      }}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <Sheet open={editing != null} title={editing === 'new' ? 'New location' : 'Edit location'} onClose={() => setEditing(null)}>
        {editing && <LocationEditor loc={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
