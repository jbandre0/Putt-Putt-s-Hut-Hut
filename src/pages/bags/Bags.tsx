import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { keys, useRows, useSettings } from '../../data/hooks'
import { findGaps, toPoints } from '../../domain/bags/analysis'
import { draft } from '../../domain/defaults'
import type { Bag, Disc } from '../../domain/types'
import { EmptyState } from '../../ui/EmptyState'
import { Field, TextField } from '../../ui/Form'
import { Sheet } from '../../ui/Sheet'

export function useBagRefresh() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return () =>
    Promise.all((['bags', 'bag_slots'] as const).map((t) => qc.invalidateQueries({ queryKey: keys.rows(adapter.householdId, t) })))
}

export function BagForm({ bag, onDone }: { bag: Bag | 'new'; onDone: (b: Bag) => void }) {
  const { adapter } = useReady()
  const settings = useSettings()
  const refresh = useBagRefresh()
  const init = bag === 'new' ? null : bag
  const [name, setName] = useState(init?.name ?? '')
  const [slots, setSlots] = useState(String(init?.max_slots ?? settings.data?.bag_default_slots ?? 20))
  const [notes, setNotes] = useState(init?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const n = Number(slots)
        if (!name.trim()) return setError('Give the bag a name.')
        if (!Number.isInteger(n) || n < 1 || n > 60) return setError('Slots should be 1 to 60.')
        const fields = { name: name.trim(), max_slots: n, notes: notes.trim() || null }
        const saved = bag === 'new' ? (await adapter.upsert('bags', draft('bags', fields)))[0]! : await adapter.update('bags', bag.id, fields)
        await refresh()
        onDone(saved)
      }}
    >
      <TextField label="Name" value={name} onChange={setName} placeholder="Tournament, practice, putting..." autoFocus />
      <TextField label="Slots" value={slots} onChange={setSlots} type="number" inputMode="numeric" />
      <Field label="Notes" htmlFor="bagnotes">
        <textarea id="bagnotes" className="input textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary">{bag === 'new' ? 'Create bag' : 'Save'}</button>
    </form>
  )
}

function BagCard({ bag, discs }: { bag: Bag; discs: Disc[] }) {
  const counts = useMemo(() => {
    const c = { putter: 0, midrange: 0, fairway: 0, distance: 0 }
    for (const p of toPoints(discs).points) c[p.speedBand]++
    return c
  }, [discs])
  const gaps = useMemo(() => findGaps(discs, [], { roomLeft: 0 }).length, [discs])
  return (
    <Link to={`/bags/${bag.id}`} className="card bag-card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2>{bag.name}</h2>
        {bag.is_active && <span className="chip chip-flip">Active</span>}
      </div>
      <div className="bag-fill">
        <span style={{ width: `${Math.min(100, (discs.length / bag.max_slots) * 100)}%` }} />
      </div>
      <p className="muted">
        {discs.length} of {bag.max_slots} · {counts.putter} putt · {counts.midrange} mid · {counts.fairway} fairway · {counts.distance} distance
      </p>
      {discs.length > 0 && gaps > 0 && <p className="faint">{gaps} open spot{gaps === 1 ? '' : 's'} on the chart</p>}
    </Link>
  )
}

export function Bags() {
  const bags = useRows('bags')
  const slots = useRows('bag_slots')
  const discs = useRows('discs')
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)

  const byBag = useMemo(() => {
    const discById = new Map((discs.data ?? []).map((d) => [d.id, d]))
    const m = new Map<string, Disc[]>()
    for (const s of slots.data ?? []) {
      const d = discById.get(s.disc_id)
      if (d) m.set(s.bag_id, [...(m.get(s.bag_id) ?? []), d])
    }
    return m
  }, [slots.data, discs.data])

  const sorted = (bags.data ?? []).slice().sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name))

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <h1>Bags</h1>
          <p>Build a bag, see the holes, swap with confidence.</p>
        </div>
        {canWrite && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            New bag
          </button>
        )}
      </header>

      {bags.isLoading ? (
        <p className="muted pulse">Loading...</p>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon="bag"
          title="No bags packed yet"
          action={
            canWrite ? (
              <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
                Pack the first bag
              </button>
            ) : undefined
          }
        >
          Tournament bag, practice bag, the bag of shame. Make one and the flight chart shows what it's missing.
        </EmptyState>
      ) : (
        <div className="bag-grid">
          {sorted.map((b) => (
            <BagCard key={b.id} bag={b} discs={byBag.get(b.id) ?? []} />
          ))}
        </div>
      )}

      <Sheet open={creating} title="New bag" onClose={() => setCreating(false)}>
        {creating && (
          <BagForm
            bag="new"
            onDone={(b) => {
              setCreating(false)
              navigate(`/bags/${b.id}`)
            }}
          />
        )}
      </Sheet>
    </div>
  )
}
