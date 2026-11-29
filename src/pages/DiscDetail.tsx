// Phase 0: read-only view so seeded data can be checked. Full detail page
// (photos, editing, history, bags, profit) arrives in Phase 1a.
import { Link, useParams } from 'react-router'
import { useRows } from '../data/hooks'
import { CONDITION_LABEL, discSubtitle, discTitle, flightLabel } from '../domain/discs'

export function DiscDetail() {
  const { id } = useParams()
  const { data, isLoading } = useRows('discs')
  const locations = useRows('locations')
  const d = data?.find((x) => x.id === id)

  if (isLoading) return <p className="muted pulse">Loading...</p>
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
  const rows: Array<[string, string | null | undefined]> = [
    ['Type', d.type],
    ['Flight', flightLabel(d)],
    ['Color', d.color],
    ['Condition', d.condition ? CONDITION_LABEL[d.condition] : null],
    ['Intent', d.intent === 'keeper' ? 'Keeper' : 'Flip'],
    ['Status', d.status],
    ['Location', loc?.name],
    ['Acquired', d.acquired_on],
    ['Tags', d.tags.join(', ')],
  ]
  return (
    <div className="stack">
      <Link to="/collection" className="muted">
        ‹ Collection
      </Link>
      <header className="row">
        <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 56, height: 56 }} />
        <div>
          <h1>{discTitle(d)}</h1>
          <p className="muted">{discSubtitle(d)}</p>
        </div>
      </header>
      <div className="card">
        {rows.map(([k, v]) => (
          <div key={k} className="settings-row">
            <span className="muted">{k}</span>
            <span>{v || '·'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
