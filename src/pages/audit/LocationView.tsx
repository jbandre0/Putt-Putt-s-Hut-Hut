// "What's in the car?" and every other spot: the discs at one location, and a
// button to check them off one by one.
import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { keys, useRows } from '../../data/hooks'
import { bagOrder } from '../../domain/bags/analysis'
import { draft } from '../../domain/defaults'
import { discSubtitle, discTitle, flightLabel, inCollection } from '../../domain/discs'
import type { DataAdapter } from '../../data/adapter'
import type { Disc, Uuid } from '../../domain/types'
import { EmptyState } from '../../ui/EmptyState'
import { useToast } from '../../ui/Toast'

export async function startAudit(
  adapter: DataAdapter,
  target: { locationId?: Uuid; bagId?: Uuid },
  expected: Disc[],
): Promise<Uuid> {
  const [audit] = await adapter.upsert('inventory_audits', draft('inventory_audits', { location_id: target.locationId ?? null, bag_id: target.bagId ?? null }))
  if (expected.length) {
    await adapter.upsert('inventory_audit_items', expected.map((d) => draft('inventory_audit_items', { audit_id: audit!.id, disc_id: d.id })))
  }
  return audit!.id
}

export function useAuditRefresh() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return () =>
    Promise.all(
      (['inventory_audits', 'inventory_audit_items', 'discs', 'bag_slots'] as const).map((t) =>
        qc.invalidateQueries({ queryKey: keys.rows(adapter.householdId, t) }),
      ),
    )
}

export function LocationView() {
  const { id } = useParams()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useAuditRefresh()
  const locations = useRows('locations')
  const discs = useRows('discs')
  const audits = useRows('inventory_audits')
  const [busy, setBusy] = useState(false)

  const loc = locations.data?.find((l) => l.id === id)
  const here = useMemo(() => bagOrder((discs.data ?? []).filter((d) => d.location_id === id && inCollection(d))), [discs.data, id])
  const past = (audits.data ?? []).filter((a) => a.location_id === id).sort((a, b) => b.started_at.localeCompare(a.started_at))
  const open = past.find((a) => !a.completed_at)
  const lastDone = past.find((a) => a.completed_at)

  if (locations.isLoading) return <p className="muted pulse">Loading...</p>
  if (!loc) return <EmptyState icon="pin" title="That spot doesn't exist anymore" action={<Link className="btn" to="/settings/locations">Locations</Link>} />

  return (
    <div className="stack">
      <Link to="/audit" className="muted">
        ‹ Inventory
      </Link>
      <header className="page-header">
        <div>
          <h1>{loc.name}</h1>
          <p>
            {here.length} disc{here.length === 1 ? '' : 's'}
            {lastDone?.completed_at ? ` · last checked ${new Date(lastDone.completed_at).toLocaleDateString()}` : ' · never checked'}
          </p>
        </div>
      </header>

      {canWrite && (
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={busy}
          onClick={async () => {
            if (open) return navigate(`/audit/${open.id}`)
            setBusy(true)
            try {
              const auditId = await startAudit(adapter, { locationId: loc.id }, here)
              await refresh()
              navigate(`/audit/${auditId}`)
            } catch (e) {
              toast({ text: (e as Error).message })
              setBusy(false)
            }
          }}
        >
          {open ? 'Continue the check in progress' : 'Check this spot'}
        </button>
      )}

      {here.length === 0 ? (
        <EmptyState icon="pin" title="Nothing here">
          No discs are assigned to {loc.name}. Move some here from the collection with Select.
        </EmptyState>
      ) : (
        <div className="card">
          {here.map((d) => (
            <Link key={d.id} to={`/collection/${d.id}`} className="settings-row" style={{ color: 'inherit', textDecoration: 'none' }}>
              <span className="row" style={{ minWidth: 0 }}>
                <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 30, height: 30 }} />
                <span className="disc-main">
                  <span className="disc-title">{discTitle(d)}</span>
                  <span className="disc-sub">{discSubtitle(d)}</span>
                </span>
              </span>
              <span className="flight">{flightLabel(d)}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
