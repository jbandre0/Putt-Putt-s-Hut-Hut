// Inventory check: walk a shelf, bin, car or bag and tap each disc as there
// or missing. Anything found that shouldn't be there can be added.
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { addToBag } from '../../data/bagOps'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { bulkPatchDiscs } from '../../data/discOps'
import { useRows } from '../../data/hooks'
import { auditCounts, planAuditOutcome, type MissingAction } from '../../domain/audit'
import { bagOrder } from '../../domain/bags/analysis'
import { draft } from '../../domain/defaults'
import { discSubtitle, discTitle, inCollection, searchText } from '../../domain/discs'
import type { Disc, InventoryAuditItem } from '../../domain/types'
import { EmptyState } from '../../ui/EmptyState'
import { Icon } from '../../ui/Icon'
import { Segmented } from '../../ui/Form'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'
import { startAudit, useAuditRefresh } from './LocationView'

export function AuditHome() {
  const { adapter } = useReady()
  const navigate = useNavigate()
  const canWrite = useCanWrite()
  const refresh = useAuditRefresh()
  const locations = useRows('locations')
  const bags = useRows('bags')
  const slots = useRows('bag_slots')
  const discs = useRows('discs')
  const audits = useRows('inventory_audits')

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of discs.data ?? []) if (d.location_id && inCollection(d)) m.set(d.location_id, (m.get(d.location_id) ?? 0) + 1)
    return m
  }, [discs.data])
  const lastCheck = (pred: (a: { location_id: string | null; bag_id: string | null }) => boolean) =>
    (audits.data ?? []).filter((a) => a.completed_at && pred(a)).sort((a, b) => b.completed_at!.localeCompare(a.completed_at!))[0]?.completed_at

  const sortedLocs = (locations.data ?? []).slice().sort((a, b) => Number(b.kind === 'car') - Number(a.kind === 'car') || a.name.localeCompare(b.name))

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <h1>Inventory</h1>
          <p>Where every disc lives, and a quick way to check it is really there.</p>
        </div>
      </header>

      {sortedLocs.length === 0 ? (
        <EmptyState icon="pin" title="No locations yet" action={<Link className="btn btn-primary" to="/settings/locations">Add locations</Link>}>
          Add the shelf, the bin and the car, then put discs there.
        </EmptyState>
      ) : (
        <section className="card more-list">
          <h2 style={{ marginBottom: 4 }}>Locations</h2>
          {sortedLocs.map((l) => {
            const last = lastCheck((a) => a.location_id === l.id)
            return (
              <Link key={l.id} to={`/locations/${l.id}`}>
                <Icon name={l.kind === 'car' ? 'car' : l.kind === 'bag' ? 'bag' : 'pin'} />
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block' }}>{l.name}</span>
                  <span className="faint" style={{ fontWeight: 500, fontSize: '0.85rem' }}>
                    {counts.get(l.id) ?? 0} discs · {last ? `checked ${new Date(last).toLocaleDateString()}` : 'never checked'}
                  </span>
                </span>
              </Link>
            )
          })}
        </section>
      )}

      {(bags.data ?? []).length > 0 && (
        <section className="card more-list">
          <h2 style={{ marginBottom: 4 }}>Bags</h2>
          {(bags.data ?? []).map((b) => {
            const expected = (slots.data ?? []).filter((s) => s.bag_id === b.id)
            const open = (audits.data ?? []).find((a) => a.bag_id === b.id && !a.completed_at)
            const last = lastCheck((a) => a.bag_id === b.id)
            return (
              <a
                key={b.id}
                href={`#/bags/${b.id}`}
                onClick={async (e) => {
                  e.preventDefault()
                  if (!canWrite) return navigate(`/bags/${b.id}`)
                  if (open) return navigate(`/audit/${open.id}`)
                  const discById = new Map((discs.data ?? []).map((d) => [d.id, d]))
                  const id = await startAudit(adapter, { bagId: b.id }, expected.map((s) => discById.get(s.disc_id)).filter((d): d is Disc => !!d))
                  await refresh()
                  navigate(`/audit/${id}`)
                }}
              >
                <Icon name="bag" />
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block' }}>Check {b.name}</span>
                  <span className="faint" style={{ fontWeight: 500, fontSize: '0.85rem' }}>
                    {expected.length} discs · {open ? 'check in progress' : last ? `checked ${new Date(last).toLocaleDateString()}` : 'never checked'}
                  </span>
                </span>
              </a>
            )
          })}
        </section>
      )}
    </div>
  )
}

function FoundSomething({ open, onClose, exclude, onPick }: { open: boolean; onClose: () => void; exclude: Set<string>; onPick: (d: Disc) => void }) {
  const discs = useRows('discs')
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!terms.length) return []
    return (discs.data ?? []).filter((d) => !exclude.has(d.id) && !d.deleted_at && terms.every((t) => searchText(d).includes(t))).slice(0, 30)
  }, [discs.data, q, exclude])
  return (
    <Sheet open={open} title="Found something else here" onClose={onClose}>
      <div className="stack" style={{ gap: 8 }}>
        <input className="input" type="search" autoFocus placeholder="Search mold, brand, color" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search discs" />
        {list.map((d) => (
          <button key={d.id} type="button" className="picker-row" onClick={() => onPick(d)}>
            <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 30, height: 30 }} />
            <span className="disc-main">
              <span className="disc-title">{discTitle(d)}</span>
              <span className="disc-sub">{discSubtitle(d)}</span>
            </span>
          </button>
        ))}
        {q && list.length === 0 && <p className="faint">No match. If it isn't in the collection yet, add it with Quick add.</p>}
      </div>
    </Sheet>
  )
}

export function AuditRun() {
  const { id } = useParams()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useAuditRefresh()
  const audits = useRows('inventory_audits')
  const items = useRows('inventory_audit_items')
  const discs = useRows('discs')
  const locations = useRows('locations')
  const bags = useRows('bags')
  const slots = useRows('bag_slots')
  const [finding, setFinding] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [missingAction, setMissingAction] = useState<MissingAction>('leave')
  const [moveMisplaced, setMoveMisplaced] = useState(true)
  const [busy, setBusy] = useState(false)

  const audit = audits.data?.find((a) => a.id === id)
  const mine = useMemo(() => (items.data ?? []).filter((i) => i.audit_id === id), [items.data, id])
  const discById = useMemo(() => new Map((discs.data ?? []).map((d) => [d.id, d])), [discs.data])
  const ordered = useMemo(() => {
    const expected = bagOrder(mine.filter((i) => i.result !== 'misplaced').map((i) => discById.get(i.disc_id)).filter((d): d is Disc => !!d))
    const byDisc = new Map(mine.map((i) => [i.disc_id, i]))
    return {
      expected: expected.map((d) => ({ d, item: byDisc.get(d.id)! })),
      misplaced: mine.filter((i) => i.result === 'misplaced').map((i) => ({ d: discById.get(i.disc_id), item: i })),
    }
  }, [mine, discById])
  const counts = auditCounts(mine)

  if (audits.isLoading || items.isLoading) return <p className="muted pulse">Loading...</p>
  if (!audit) return <EmptyState icon="pin" title="That check isn't here" action={<Link className="btn" to="/audit">Inventory</Link>} />

  const placeName = audit.location_id
    ? (locations.data?.find((l) => l.id === audit.location_id)?.name ?? 'Location')
    : (bags.data?.find((b) => b.id === audit.bag_id)?.name ?? 'Bag')
  const done = !!audit.completed_at

  const setResult = async (item: InventoryAuditItem, result: InventoryAuditItem['result']) => {
    if (!canWrite || done) return
    await adapter.update('inventory_audit_items', item.id, { result: item.result === result ? 'pending' : result })
    await refresh()
  }

  async function finish() {
    setBusy(true)
    try {
      const plan = planAuditOutcome(mine, { locationId: audit!.location_id, bagId: audit!.bag_id }, { missing: missingAction, moveMisplaced }, new Date().toISOString())
      const patches = new Map(plan.discPatches.map((p) => [p.id, p.patch]))
      const touched = (discs.data ?? []).filter((d) => patches.has(d.id))
      if (touched.length) await bulkPatchDiscs(adapter, touched, (d) => patches.get(d.id)!)
      if (plan.addToBag.length && audit!.bag_id) await addToBag(adapter, audit!.bag_id, plan.addToBag, slots.data ?? [])
      await adapter.update('inventory_audits', audit!.id, { completed_at: new Date().toISOString() })
      await refresh()
      setFinishing(false)
      toast({ text: `Check done: ${counts.verified + counts.misplaced} confirmed, ${counts.missing} missing.` })
      navigate(audit!.location_id ? `/locations/${audit!.location_id}` : `/bags/${audit!.bag_id}`)
    } catch (e) {
      toast({ text: `Couldn't finish: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <Link to="/audit" className="muted">
        ‹ Inventory
      </Link>
      <header>
        <h1>Checking {placeName}</h1>
        <p className="muted">
          {done
            ? `Finished ${new Date(audit.completed_at!).toLocaleDateString()}`
            : `${counts.total - counts.pending} of ${counts.total} checked. Tap Here or Missing for each disc.`}
        </p>
        <div className="bag-fill" style={{ marginTop: 10 }}>
          <span style={{ width: `${counts.total ? ((counts.total - counts.pending) / counts.total) * 100 : 100}%` }} />
        </div>
      </header>

      {ordered.expected.length === 0 && <p className="muted">Nothing was expected here. Add anything you find below.</p>}

      <div className="card audit-list">
        {ordered.expected.map(({ d, item }) => (
          <div key={item.id} className={`audit-row ${item.result}`}>
            <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 30, height: 30 }} />
            <span className="disc-main">
              <span className="disc-title">{discTitle(d)}</span>
              <span className="disc-sub">{discSubtitle(d)}</span>
            </span>
            <button type="button" className="audit-btn here" aria-pressed={item.result === 'verified'} disabled={!canWrite || done} onClick={() => setResult(item, 'verified')}>
              ✓ Here
            </button>
            <button type="button" className="audit-btn missing" aria-pressed={item.result === 'missing'} disabled={!canWrite || done} onClick={() => setResult(item, 'missing')}>
              ✕
            </button>
          </div>
        ))}
      </div>

      {ordered.misplaced.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 6 }}>Found here, not expected</h2>
          {ordered.misplaced.map(({ d, item }) => (
            <div key={item.id} className="settings-row">
              <span>
                {d ? discTitle(d) : 'Disc'} <span className="muted">{d ? discSubtitle(d) : ''}</span>
              </span>
              {canWrite && !done && (
                <button
                  type="button"
                  className="btn icon-btn sm"
                  aria-label="Remove"
                  onClick={async () => {
                    await adapter.delete('inventory_audit_items', item.id)
                    await refresh()
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {canWrite && !done && (
        <>
          <button type="button" className="btn btn-block" onClick={() => setFinding(true)}>
            Found something else here
          </button>
          <div className="form-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={() => setFinishing(true)}>
              Finish check
            </button>
          </div>
        </>
      )}

      <FoundSomething
        open={finding}
        onClose={() => setFinding(false)}
        exclude={new Set(mine.map((i) => i.disc_id))}
        onPick={async (d) => {
          await adapter.upsert('inventory_audit_items', draft('inventory_audit_items', { audit_id: audit.id, disc_id: d.id, result: 'misplaced', found_location_id: audit.location_id }))
          await refresh()
          setFinding(false)
          toast({ text: `${discTitle(d)} noted as found here.` })
        }}
      />

      <Sheet open={finishing} title="Finish check" onClose={() => setFinishing(false)}>
        <div className="stack">
          <p>
            <strong>{counts.verified}</strong> here, <strong>{counts.missing}</strong> missing, <strong>{counts.misplaced}</strong> found that
            weren't expected{counts.pending ? `, ${counts.pending} not checked (left alone)` : ''}.
          </p>
          {counts.missing > 0 && (
            <div className="field">
              <label>The {counts.missing} missing</label>
              <Segmented
                label="Missing discs"
                value={missingAction}
                options={[
                  { value: 'leave', label: 'Leave as is' },
                  ...(audit.location_id ? [{ value: 'clear_location' as const, label: 'Clear location' }] : []),
                  { value: 'lost', label: 'Mark lost' },
                ]}
                onChange={setMissingAction}
              />
            </div>
          )}
          {counts.misplaced > 0 && (
            <label className="row">
              <input type="checkbox" checked={moveMisplaced} onChange={(e) => setMoveMisplaced(e.target.checked)} style={{ width: 22, height: 22 }} />
              {audit.location_id ? `Move the ${counts.misplaced} found discs to ${placeName}` : `Add the ${counts.misplaced} found discs to ${placeName}`}
            </label>
          )}
          <button type="button" className="btn btn-primary" disabled={busy} onClick={finish}>
            {busy ? 'Saving...' : 'Finish'}
          </button>
        </div>
      </Sheet>
    </div>
  )
}
