import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useRows } from '../../data/hooks'
import { useAddPhotos, useRemovePhoto, useSetCoverPhoto, useSoftDelete, useUpdate, useUpsert } from '../../data/mutations'
import { draft, todayIso } from '../../domain/defaults'
import {
  CONDITION_LABEL,
  discSubtitle,
  discTitle,
  flightLabel,
  fmtFlightNum,
  hasPersonalFlight,
  STATUS_LABEL,
  TYPE_LABEL,
} from '../../domain/discs'
import { formatCentsShort } from '../../domain/money/format'
import { CONDITIONS, type Condition, type Disc } from '../../domain/types'
import { Field } from '../../ui/Form'
import { Icon } from '../../ui/Icon'
import { StoredPhoto } from '../../ui/Photo'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  if (children == null || children === '' || children === false) return null
  return (
    <div className="settings-row">
      <span className="muted">{k}</span>
      <span className="row-value">{children}</span>
    </div>
  )
}

function Photos({ disc, canWrite }: { disc: Disc; canWrite: boolean }) {
  const add = useAddPhotos()
  const remove = useRemovePhoto()
  const cover = useSetCoverPhoto()
  const toast = useToast()
  const [progress, setProgress] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)

  async function onFiles(list: FileList | null) {
    const files = [...(list ?? [])]
    if (!files.length) return
    setProgress(`Shrinking and saving 0 of ${files.length}...`)
    try {
      await add.mutateAsync({ disc, files, onProgress: (n) => setProgress(`Shrinking and saving ${n} of ${files.length}...`) })
      toast({ text: files.length === 1 ? 'Photo added.' : `${files.length} photos added.` })
    } catch (e) {
      toast({ text: (e as Error).message })
    } finally {
      setProgress(null)
      if (pick.current) pick.current.value = ''
      if (camera.current) camera.current.value = ''
    }
  }

  return (
    <section className="stack" style={{ gap: 10 }}>
      {disc.photo_paths.length > 0 ? (
        <div className="photo-strip">
          {disc.photo_paths.map((p, i) => (
            <button key={p} type="button" className="photo-tile" onClick={() => setViewing(p)} aria-label={`Open photo ${i + 1}`}>
              <StoredPhoto path={p} thumb={false} alt={`${discTitle(disc)} photo ${i + 1}`} className="disc-photo" />
              {i === 0 && <span className="chip photo-badge">Cover</span>}
            </button>
          ))}
        </div>
      ) : (
        <div className="photo-empty">
          <span className="swatch" style={{ ['--swatch' as string]: disc.color_hex ?? '#8a8a8a', width: 96, height: 96 }} />
          <span className="muted">No photos yet</span>
        </div>
      )}
      {canWrite && (
        <div className="row">
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFiles(e.target.files)} />
          <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
          <button type="button" className="btn" style={{ flex: 1 }} disabled={!!progress} onClick={() => camera.current?.click()}>
            Take photo
          </button>
          <button type="button" className="btn" style={{ flex: 1 }} disabled={!!progress} onClick={() => pick.current?.click()}>
            Add from library
          </button>
        </div>
      )}
      {progress && (
        <p className="muted pulse" aria-live="polite">
          {progress}
        </p>
      )}

      <Sheet open={!!viewing} title="Photo" onClose={() => setViewing(null)}>
        {viewing && (
          <div className="stack">
            <StoredPhoto path={viewing} alt={discTitle(disc)} className="photo-full" />
            {canWrite && (
              <div className="row">
                {disc.photo_paths[0] !== viewing && (
                  <button
                    type="button"
                    className="btn"
                    style={{ flex: 1 }}
                    onClick={() => {
                      cover.mutate(disc, viewing)
                      setViewing(null)
                    }}
                  >
                    Make cover
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ flex: 1 }}
                  onClick={async () => {
                    if (!confirm('Delete this photo? This one cannot be undone.')) return
                    await remove.mutateAsync({ disc, path: viewing })
                    setViewing(null)
                    toast({ text: 'Photo deleted.' })
                  }}
                >
                  Delete photo
                </button>
              </div>
            )}
          </div>
        )}
      </Sheet>
    </section>
  )
}

function ConditionLog({ disc, canWrite }: { disc: Disc; canWrite: boolean }) {
  const log = useRows('disc_condition_log')
  const addLog = useUpsert('disc_condition_log')
  const update = useUpdate('discs')
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [cond, setCond] = useState<Condition | ''>(disc.condition ?? '')
  const [wear, setWear] = useState('')
  const [flight, setFlight] = useState('')

  const entries = useMemo(
    () =>
      (log.data ?? [])
        .filter((l) => l.disc_id === disc.id)
        .sort((a, b) => b.logged_on.localeCompare(a.logged_on) || b.created_at.localeCompare(a.created_at)),
    [log.data, disc.id],
  )

  return (
    <section className="card">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h2>Condition history</h2>
        {canWrite && (
          <button type="button" className="btn" onClick={() => setOpen(true)}>
            Log condition
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="muted">
          {disc.condition_acquired ? `Came in ${CONDITION_LABEL[disc.condition_acquired]?.toLowerCase()}. ` : ''}
          No condition updates yet.
        </p>
      ) : (
        <ul className="timeline">
          {entries.map((e) => (
            <li key={e.id}>
              <strong>{e.condition ? CONDITION_LABEL[e.condition] : 'Note'}</strong>
              <span className="faint"> · {e.logged_on}</span>
              {e.wear_notes && <p>{e.wear_notes}</p>}
              {e.flight_change_notes && <p className="muted">Flight: {e.flight_change_notes}</p>}
            </li>
          ))}
          {disc.condition_acquired && (
            <li>
              <strong>{CONDITION_LABEL[disc.condition_acquired]}</strong>
              <span className="faint"> · when acquired{disc.acquired_on ? `, ${disc.acquired_on}` : ''}</span>
            </li>
          )}
        </ul>
      )}

      <Sheet open={open} title="Log condition" onClose={() => setOpen(false)}>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            await addLog.mutateAsync(
              draft('disc_condition_log', {
                disc_id: disc.id,
                logged_on: todayIso(),
                condition: cond || null,
                wear_notes: wear.trim() || null,
                flight_change_notes: flight.trim() || null,
              }),
            )
            const patch: Partial<Disc> = {}
            if (cond && cond !== disc.condition) {
              patch.condition = cond
              patch.condition_updated_at = new Date().toISOString()
            }
            if (wear.trim()) patch.wear_notes = wear.trim()
            if (Object.keys(patch).length) await update.mutateAsync({ id: disc.id, patch })
            setOpen(false)
            setWear('')
            setFlight('')
            toast({ text: 'Condition logged.' })
          }}
        >
          <Field label="Condition now" htmlFor="lc">
            <select id="lc" className="select" value={cond} onChange={(e) => setCond(e.target.value as Condition | '')}>
              <option value="">No change</option>
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {CONDITION_LABEL[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Wear notes" htmlFor="lw">
            <input id="lw" className="input" value={wear} onChange={(e) => setWear(e.target.value)} placeholder="Big tree hit, small taco" />
          </Field>
          <Field label="Flight changes" htmlFor="lf">
            <input id="lf" className="input" value={flight} onChange={(e) => setFlight(e.target.value)} placeholder="Turns over more now" />
          </Field>
          <button className="btn btn-primary" disabled={addLog.isPending}>
            Save entry
          </button>
        </form>
      </Sheet>
    </section>
  )
}

export function DiscDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const canWrite = useCanWrite()
  const discs = useRows('discs')
  const locations = useRows('locations')
  const bags = useRows('bags')
  const slots = useRows('bag_slots')
  const del = useSoftDelete('discs')
  const d = discs.data?.find((x) => x.id === id)

  if (discs.isLoading) return <p className="muted pulse">Loading...</p>
  if (!d) {
    return (
      <div className="stack">
        <p>That disc wandered off. Maybe it's in the pond.</p>
        <Link className="btn" to="/collection">
          Back to collection
        </Link>
      </div>
    )
  }

  const loc = locations.data?.find((l) => l.id === d.location_id)
  const inBags = (slots.data ?? [])
    .filter((s) => s.disc_id === d.id)
    .map((s) => bags.data?.find((b) => b.id === s.bag_id)?.name)
    .filter(Boolean)
  const personal = hasPersonalFlight(d)

  return (
    <div className="stack detail">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Link to="/collection" className="muted">
          ‹ Collection
        </Link>
        {canWrite && (
          <Link to={`/collection/${d.id}/edit`} className="btn btn-primary">
            Edit
          </Link>
        )}
      </div>

      <header>
        <h1>{discTitle(d)}</h1>
        <p className="muted">{discSubtitle(d) || 'No details yet'}</p>
        <div className="row" style={{ flexWrap: 'wrap', marginTop: 8, gap: 6 }}>
          <span className={`chip ${d.intent === 'keeper' ? 'chip-keeper' : 'chip-flip'}`}>{d.intent === 'keeper' ? 'Keeper' : 'Flip'}</span>
          {d.status !== 'owned' && <span className={`chip ${d.status === 'listed' ? 'chip-listed' : ''}`}>{STATUS_LABEL[d.status]}</span>}
          {d.type && <span className="chip">{TYPE_LABEL[d.type]}</span>}
          {d.is_special && <span className="chip chip-flip">Special</span>}
          {d.is_draft && <span className="chip">Draft</span>}
          {inBags.length > 0 && <span className="chip">In {inBags.join(', ')}</span>}
        </div>
      </header>

      <Photos disc={d} canWrite={canWrite} />

      {canWrite && (
        <Link to={`/collection/quick?like=${d.id}`} className="btn btn-block">
          <Icon name="plus" size={18} /> Add another like this
        </Link>
      )}

      <section className="card">
        <h2 style={{ marginBottom: 10 }}>Flight</h2>
        <div className="flight-big">
          {(['speed', 'glide', 'turn', 'fade'] as const).map((k) => (
            <div key={k}>
              <span className="flight-num">{fmtFlightNum(d[k])}</span>
              <span className="faint">{k[0]!.toUpperCase() + k.slice(1)}</span>
            </div>
          ))}
        </div>
        {personal && (
          <p className="muted" style={{ marginTop: 10 }}>
            How it flies for you:{' '}
            <strong>
              {flightLabel({ speed: d.personal_speed, glide: d.personal_glide, turn: d.personal_turn, fade: d.personal_fade })}
            </strong>
          </p>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginBottom: 4 }}>Details</h2>
        <Row k="Color">
          {d.color || d.color_hex ? (
            <span className="row" style={{ gap: 8 }}>
              <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 20, height: 20 }} />
              {d.color}
            </span>
          ) : null}
        </Row>
        <Row k="Weight">{d.weight_g ? `${d.weight_g} g` : null}</Row>
        <Row k="Plastic">{d.plastic}</Row>
        <Row k="Stamp">{d.stamp}</Row>
        <Row k="Condition">{d.condition ? CONDITION_LABEL[d.condition] : null}</Row>
        <Row k="Wear">{d.wear_notes}</Row>
        <Row k="Location">{loc?.name ?? (d.location_id ? 'Removed location' : null)}</Row>
        <Row k="Tags">{d.tags.length ? d.tags.join(', ') : null}</Row>
        <Row k="Special">{d.is_special ? d.special_notes || 'Yes' : null}</Row>
        <Row k="Estimated value">{d.estimated_value_cents != null ? `${formatCentsShort(d.estimated_value_cents)} (estimate)` : null}</Row>
        <Row k="Notes">{d.notes}</Row>
      </section>

      {(d.acquired_on || d.acquired_source_type || d.acquired_source_name || d.previous_owner || d.acquisition_notes || d.acquired_new != null) && (
        <section className="card">
          <h2 style={{ marginBottom: 4 }}>Where it came from</h2>
          <Row k="Acquired">{d.acquired_on}</Row>
          <Row k="Source">{[d.acquired_source_type, d.acquired_source_name].filter(Boolean).join(': ')}</Row>
          <Row k="New or used">{d.acquired_new == null ? null : d.acquired_new ? 'New' : 'Used'}</Row>
          <Row k="Previous owner">{d.previous_owner}</Row>
          <Row k="Notes">{d.acquisition_notes}</Row>
        </section>
      )}

      <ConditionLog disc={d} canWrite={canWrite} />

      <section className="card">
        <h2 style={{ marginBottom: 6 }}>Money</h2>
        <p className="muted">What you paid, what it sold for, and the profit show up here once the Business section is built.</p>
      </section>

      {canWrite && (
        <button
          type="button"
          className="btn btn-danger"
          onClick={async () => {
            const undo = await del.mutateAsync([d.id])
            navigate('/collection')
            toast({ text: `${discTitle(d)} removed.`, action: { label: 'Undo', run: undo } })
          }}
        >
          <Icon name="logout" size={18} /> Remove from collection
        </button>
      )}
    </div>
  )
}
