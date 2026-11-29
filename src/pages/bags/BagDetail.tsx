import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { addToBag, deleteBag, duplicateBag, removeFromBag, setActiveBag } from '../../data/bagOps'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { useRows } from '../../data/hooks'
import { bagOrder, findGaps, findOverlaps, SPEED_BAND_LABEL, toPoints, type SpeedBand } from '../../domain/bags/analysis'
import { discSubtitle, discTitle, flightLabel, fmtFlightNum, hasPersonalFlight } from '../../domain/discs'
import type { BagSlot, Disc } from '../../domain/types'
import { EmptyState } from '../../ui/EmptyState'
import { FlightChart } from '../../ui/FlightChart'
import { Segmented } from '../../ui/Form'
import { Icon } from '../../ui/Icon'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'
import { BagForm, useBagRefresh } from './Bags'
import { DiscPicker } from './DiscPicker'

type Tab = 'discs' | 'chart' | 'gaps'

function SelectedDisc({ disc, onRemove }: { disc: Disc; onRemove?: () => void }) {
  return (
    <div className="card row" style={{ justifyContent: 'space-between' }}>
      <Link to={`/collection/${disc.id}`} className="row" style={{ color: 'inherit', textDecoration: 'none', minWidth: 0 }}>
        <span className="swatch" style={{ ['--swatch' as string]: disc.color_hex ?? '#8a8a8a', width: 32, height: 32 }} />
        <span className="disc-main">
          <span className="disc-title">{discTitle(disc)}</span>
          <span className="disc-sub">
            {flightLabel(disc)}
            {hasPersonalFlight(disc) &&
              ` · yours ${[disc.personal_speed ?? disc.speed, disc.personal_glide ?? disc.glide, disc.personal_turn ?? disc.turn, disc.personal_fade ?? disc.fade].map(fmtFlightNum).join(' | ')}`}
          </span>
        </span>
      </Link>
      {onRemove && (
        <button type="button" className="btn btn-danger" onClick={onRemove}>
          Remove
        </button>
      )}
    </div>
  )
}

export function BagDetail() {
  const { id } = useParams()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useBagRefresh()
  const bags = useRows('bags')
  const slots = useRows('bag_slots')
  const discs = useRows('discs')
  const [tab, setTab] = useState<Tab>('discs')
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)

  const bag = bags.data?.find((b) => b.id === id)
  const mySlots: BagSlot[] = useMemo(() => (slots.data ?? []).filter((s) => s.bag_id === id), [slots.data, id])
  const discById = useMemo(() => new Map((discs.data ?? []).map((d) => [d.id, d])), [discs.data])
  const inBag = useMemo(() => bagOrder(mySlots.map((s) => discById.get(s.disc_id)).filter((d): d is Disc => !!d)), [mySlots, discById])
  const inBagIds = useMemo(() => new Set(inBag.map((d) => d.id)), [inBag])
  const slotByDisc = useMemo(() => new Map(mySlots.map((s) => [s.disc_id, s])), [mySlots])
  const gaps = useMemo(() => (bag ? findGaps(inBag, discs.data ?? [], { roomLeft: bag.max_slots - inBag.length }) : []), [bag, inBag, discs.data])
  const overlaps = useMemo(() => findOverlaps(inBag), [inBag])
  const groups = useMemo(() => {
    const { points, unplotted } = toPoints(inBag)
    const g = new Map<SpeedBand | 'unknown', Disc[]>()
    for (const p of points) g.set(p.speedBand, [...(g.get(p.speedBand) ?? []), p.disc])
    if (unplotted.length) g.set('unknown', unplotted)
    return g
  }, [inBag])

  if (bags.isLoading || slots.isLoading) return <p className="muted pulse">Loading...</p>
  if (!bag) {
    return (
      <EmptyState icon="bag" title="That bag isn't here" action={<Link className="btn" to="/bags">All bags</Link>}>
        It may have been deleted.
      </EmptyState>
    )
  }

  const removeDisc = async (d: Disc) => {
    const slot = slotByDisc.get(d.id)
    if (!slot) return
    await removeFromBag(adapter, [slot.id])
    await refresh()
    toast({
      text: `${discTitle(d)} out of ${bag.name}.`,
      action: {
        label: 'Undo',
        run: async () => {
          await adapter.restore('bag_slots', slot.id)
          await refresh()
        },
      },
    })
  }

  const sel = selected ? discById.get(selected) : undefined

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Link to="/bags" className="muted">
          ‹ Bags
        </Link>
        {canWrite && (
          <button type="button" className="btn" onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </div>
      <header>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1>{bag.name}</h1>
            <p className="muted">
              {inBag.length} of {bag.max_slots} discs{bag.notes ? ` · ${bag.notes}` : ''}
            </p>
          </div>
          {bag.is_active ? (
            <span className="chip chip-flip">Active bag</span>
          ) : (
            canWrite && (
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  await setActiveBag(adapter, bags.data ?? [], bag.id)
                  await refresh()
                  toast({ text: `${bag.name} is the active bag.` })
                }}
              >
                Make active
              </button>
            )
          )}
        </div>
        <div className="bag-fill" style={{ marginTop: 10 }}>
          <span style={{ width: `${Math.min(100, (inBag.length / bag.max_slots) * 100)}%` }} />
        </div>
      </header>

      <Segmented
        label="Bag view"
        value={tab}
        options={[
          { value: 'discs', label: 'Discs' },
          { value: 'chart', label: 'Chart' },
          { value: 'gaps', label: gaps.length || overlaps.length ? `Ideas (${gaps.length + overlaps.length})` : 'Ideas' },
        ]}
        onChange={setTab}
      />

      {canWrite && (
        <button type="button" className="btn btn-primary btn-block" onClick={() => setPicking(true)} disabled={inBag.length >= bag.max_slots}>
          <Icon name="plus" size={18} /> {inBag.length >= bag.max_slots ? 'Bag is full' : 'Add discs'}
        </button>
      )}

      {tab === 'discs' &&
        (inBag.length === 0 ? (
          <EmptyState icon="bag" title="An empty bag">
            Tap Add discs and pick what goes in. Twenty discs takes about a minute.
          </EmptyState>
        ) : (
          [...groups.entries()].map(([band, list]) => (
            <section key={band} className="card">
              <h2 style={{ marginBottom: 6 }}>
                {band === 'unknown' ? 'No flight numbers yet' : SPEED_BAND_LABEL[band]}{' '}
                <span className="faint">{list.length}</span>
              </h2>
              {list.map((d) => (
                <div key={d.id} className="settings-row">
                  <Link to={`/collection/${d.id}`} className="row" style={{ color: 'inherit', textDecoration: 'none', minWidth: 0, flex: 1 }}>
                    <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 30, height: 30 }} />
                    <span className="disc-main">
                      <span className="disc-title">{discTitle(d)}</span>
                      <span className="disc-sub">{discSubtitle(d)}</span>
                    </span>
                    <span className="flight">{flightLabel(d)}</span>
                  </Link>
                  {canWrite && (
                    <button type="button" className="btn icon-btn sm" aria-label={`Remove ${discTitle(d)} from bag`} onClick={() => removeDisc(d)}>
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </section>
          ))
        ))}

      {tab === 'chart' && (
        <>
          <div className="card">
            <FlightChart discs={inBag} mode="bag" selectedId={selected} onSelect={(d) => setSelected(d.id === selected ? null : d.id)} />
          </div>
          {sel && <SelectedDisc disc={sel} onRemove={canWrite ? () => removeDisc(sel).then(() => setSelected(null)) : undefined} />}
          {!sel && inBag.length > 0 && <p className="hint">Tap a dot to see the disc. Shaded spots are open.</p>}
        </>
      )}

      {tab === 'gaps' && (
        <>
          {gaps.length === 0 && overlaps.length === 0 && (
            <EmptyState icon="chart" title="Nicely balanced">
              Every spot on the chart is covered and nothing doubles up. Go throw.
            </EmptyState>
          )}
          {gaps.map((g) => (
            <section key={g.cell} className="card idea">
              <p>{g.message}</p>
              {g.candidates.length > 0 ? (
                <>
                  <p className="faint" style={{ margin: '6px 0' }}>
                    You already own {g.candidates.length === 1 ? 'one' : g.candidates.length} that fit{g.candidates.length === 1 ? 's' : ''}:
                  </p>
                  <div className="chip-row wrap" style={{ margin: 0 }}>
                    {g.candidates.slice(0, 6).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className="filter-chip"
                        disabled={!canWrite || inBag.length >= bag.max_slots}
                        onClick={async () => {
                          await addToBag(adapter, bag.id, [d.id], slots.data ?? [])
                          await refresh()
                          toast({ text: `${discTitle(d)} added.` })
                        }}
                      >
                        + {discTitle(d)} <span className="count">{flightLabel(d)}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="faint" style={{ marginTop: 6 }}>
                  Nothing in the collection fits this spot yet. Wishlist material?
                </p>
              )}
            </section>
          ))}
          {overlaps.map((o, i) => (
            <section key={i} className="card idea overlap">
              <p>{o.message}</p>
            </section>
          ))}
          <p className="hint">These are suggestions from the flight numbers, not rules. Your arm knows best.</p>
        </>
      )}

      <DiscPicker
        open={picking}
        bag={bag}
        inBag={inBagIds}
        onClose={() => setPicking(false)}
        onAdd={async (ids) => {
          await addToBag(adapter, bag.id, ids, slots.data ?? [])
          await refresh()
          toast({ text: `${ids.length} added to ${bag.name}.` })
        }}
      />

      <Sheet open={editing} title="Edit bag" onClose={() => setEditing(false)}>
        {editing && (
          <div className="stack">
            <BagForm bag={bag} onDone={() => setEditing(false)} />
            <div className="row">
              <button
                type="button"
                className="btn"
                style={{ flex: 1 }}
                onClick={async () => {
                  const copy = await duplicateBag(adapter, bag, slots.data ?? [])
                  await refresh()
                  setEditing(false)
                  navigate(`/bags/${copy.id}`)
                }}
              >
                Duplicate
              </button>
              {bag.is_active && (
                <button
                  type="button"
                  className="btn"
                  style={{ flex: 1 }}
                  onClick={async () => {
                    await setActiveBag(adapter, bags.data ?? [], null)
                    await refresh()
                    setEditing(false)
                  }}
                >
                  Not active
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger"
                style={{ flex: 1 }}
                onClick={async () => {
                  const undo = await deleteBag(adapter, bag, slots.data ?? [])
                  await refresh()
                  navigate('/bags')
                  toast({ text: `${bag.name} deleted.`, action: { label: 'Undo', run: async () => { await undo(); await refresh() } } })
                }}
              >
                Delete bag
              </button>
            </div>
            <p className="hint">Deleting a bag never touches the discs.</p>
          </div>
        )}
      </Sheet>
    </div>
  )
}
