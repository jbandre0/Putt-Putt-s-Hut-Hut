import { Link } from 'react-router'
import { APP } from '../config'
import { useRows } from '../data/hooks'
import { inCollection } from '../domain/discs'
import { BrandBadge } from '../ui/Brand'
import { EmptyState } from '../ui/EmptyState'
import { Icon, type IconName } from '../ui/Icon'
import { BackupStatus } from './settings/Backup'

function Kpi({ icon, value, label }: { icon: IconName; value: string | number; label: string }) {
  return (
    <div className="card kpi">
      <Icon name={icon} />
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
    </div>
  )
}

export function Home() {
  const discs = useRows('discs')
  const bags = useRows('bags')
  const slots = useRows('bag_slots')
  const locations = useRows('locations')
  const cars = (locations.data ?? []).filter((l) => l.kind === 'car')
  const activeBag = bags.data?.find((b) => b.is_active)
  const activeCount = activeBag ? (slots.data ?? []).filter((s) => s.bag_id === activeBag.id).length : 0
  const owned = (discs.data ?? []).filter(inCollection)
  const keepers = owned.filter((d) => d.intent === 'keeper').length
  const flips = owned.filter((d) => d.intent === 'flip').length
  const listed = owned.filter((d) => d.status === 'listed').length

  return (
    <div className="stack">
      <section className="hero" aria-label={APP.name}>
        <BrandBadge size={84} />
        <div>
          <div className="wordmark">
            Putt Putt's
            <br />
            Hut Hut
          </div>
          <p>{APP.tagline}</p>
        </div>
      </section>

      <section className="kpis" aria-label="At a glance">
        <Kpi icon="disc" value={discs.isLoading ? '...' : owned.length} label="Discs in the hut" />
        <Kpi icon="heart" value={discs.isLoading ? '...' : keepers} label="Keepers" />
        <Kpi icon="tag" value={discs.isLoading ? '...' : flips} label="Flips" />
        <Kpi icon="bag" value={bags.isLoading ? '...' : (bags.data?.length ?? 0)} label="Bags" />
      </section>

      {!discs.isLoading && owned.length === 0 && (
        <EmptyState
          icon="disc"
          title="The hut is empty. Suspiciously empty."
          action={
            <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
              <Link className="btn btn-primary" to="/collection/quick">
                Quick add
              </Link>
              <Link className="btn" to="/collection/import">
                Import a spreadsheet
              </Link>
            </div>
          }
        >
          Every legendary stash starts with one disc. Add them fast, or bring in a spreadsheet.
        </EmptyState>
      )}

      {owned.length > 0 && (
        <Link to="/collection/stats" className="card quick-card">
          <Icon name="chart" />
          <span>
            <strong>Collection stats</strong>
            <span className="faint">Brands, molds, growth, and what things cost</span>
          </span>
        </Link>
      )}

      {(activeBag || cars.length > 0) && (
        <section className="quick-cards">
          {activeBag && (
            <Link to={`/bags/${activeBag.id}`} className="card quick-card">
              <Icon name="bag" />
              <span>
                <strong>{activeBag.name}</strong>
                <span className="faint">Active bag · {activeCount} discs</span>
              </span>
            </Link>
          )}
          {cars.map((c) => {
            const n = owned.filter((d) => d.location_id === c.id).length
            return (
              <Link key={c.id} to={`/locations/${c.id}`} className="card quick-card">
                <Icon name="car" />
                <span>
                  <strong>What's in the car</strong>
                  <span className="faint">
                    {c.name} · {n} disc{n === 1 ? '' : 's'}
                  </span>
                </span>
              </Link>
            )
          })}
        </section>
      )}

      {owned.length > 0 && <BackupStatus compact />}

      {listed > 0 && (
        <div className="card row">
          <Icon name="dollar" />
          <span>
            <strong>{listed}</strong> {listed === 1 ? 'disc is' : 'discs are'} listed for sale right now.
          </span>
        </div>
      )}
    </div>
  )
}
