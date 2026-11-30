// Collection intelligence: totals, breakdowns, growth, and what things cost.
import { useMemo } from 'react'
import { Link } from 'react-router'
import { useMoney } from '../../data/money'
import { collectionStats } from '../../domain/analytics'
import { formatCents, formatCentsShort } from '../../domain/money/format'
import { ColumnChart, RankChart } from '../../ui/BarChart'
import { EmptyState } from '../../ui/EmptyState'

const count = (n: number) => n.toLocaleString('en-US')
const monthLabel = (key: string) => {
  const [y, m] = key.split('-')
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString('en-US', { month: 'short' }) + ` ${y!.slice(2)}`
}

function Hero({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card kpi stat-hero">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      <span className="faint" style={{ fontSize: '0.82rem' }}>
        {sub}
      </span>
    </div>
  )
}

export function Stats() {
  const money = useMoney()
  const s = useMemo(() => collectionStats(money.discs, money.ledger), [money.discs, money.ledger])

  if (money.isLoading) return <p className="muted pulse">Counting...</p>

  const header = (
    <header className="page-header">
      <div>
        <Link to="/collection" className="muted">
          ‹ Collection
        </Link>
        <h1>Collection stats</h1>
      </div>
    </header>
  )

  if (s.total === 0) {
    return (
      <div className="stack">
        {header}
        <EmptyState icon="chart" title="Nothing to count yet">
          Add some discs and this fills up with brands, molds, growth and what things cost.
        </EmptyState>
      </div>
    )
  }

  const keeperPct = Math.round((s.keepers / s.total) * 100)
  const recentGrowth = s.growth.slice(-24)

  return (
    <div className="stack">
      {header}

      <section className="kpis">
        <Hero label="Total collection" value={count(s.total)} sub="Discs in the hut" />
        <Hero
          label="Estimated value"
          value={s.estimatedCount ? formatCentsShort(s.estimatedValue) : '·'}
          sub={s.estimatedCount ? `Manual estimates on ${count(s.estimatedCount)} discs` : 'Add estimates on discs to see this'}
        />
        <Hero label="Most collected" value={s.mostCollected?.label || '·'} sub={s.mostCollected ? `${count(s.mostCollected.count)} discs` : ''} />
        <Hero label="Most common type" value={s.mostCommonType?.label.replace(/ drivers$/, '') ?? '·'} sub={s.mostCommonType ? `${count(s.mostCommonType.count)} discs` : ''} />
      </section>

      <section className="card">
        <h2 style={{ marginBottom: 8 }}>Keepers and flips</h2>
        <div className="split-bar" role="img" aria-label={`${s.keepers} keepers, ${s.flips} flips`}>
          <span className="split-keep" style={{ width: `${keeperPct}%` }} />
          <span className="split-flip" style={{ width: `${100 - keeperPct}%` }} />
        </div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
          <span>
            <span className="legend-dot split-keep" /> Keepers <strong>{count(s.keepers)}</strong>
          </span>
          <span>
            <span className="legend-dot split-flip" /> Flips <strong>{count(s.flips)}</strong>
          </span>
        </div>
        {(s.special > 0 || s.drafts > 0) && (
          <p className="faint" style={{ marginTop: 6 }}>
            {s.special > 0 && `${count(s.special)} special editions. `}
            {s.drafts > 0 && `${count(s.drafts)} drafts not counted yet.`}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Collection breakdown</h2>
        <RankChart unit="Type" valueLabel="Discs" fmt={count} bars={s.byType.map((c) => ({ key: c.key, label: c.label, value: c.count }))} />
      </section>

      {recentGrowth.length > 0 && (
        <section className="card">
          <h2>Growth</h2>
          <ColumnChart
            unit="Month"
            valueLabel="Added"
            fmt={count}
            readoutFmt={(n) => `${count(n)} added`}
            bars={recentGrowth.map((g) => ({ key: g.key, label: monthLabel(g.key), value: g.added, detail: `${count(g.total)} total` }))}
          />
          {s.undated > 0 && <p className="hint">{count(s.undated)} discs have no date acquired and count toward the start.</p>}
        </section>
      )}

      <section className="card">
        <h2>Top brands</h2>
        <RankChart unit="Brand" valueLabel="Discs" fmt={count} bars={s.byManufacturer.slice(0, 8).map((c) => ({ key: c.key, label: c.label, value: c.count }))} />
      </section>

      <section className="card">
        <h2>Top molds</h2>
        <RankChart unit="Mold" valueLabel="Discs" fmt={count} bars={s.byMold.slice(0, 8).map((c) => ({ key: c.key, label: c.label, value: c.count }))} />
      </section>

      {s.byPlastic.length > 0 && (
        <section className="card">
          <h2>Top plastics</h2>
          <RankChart unit="Plastic" valueLabel="Discs" fmt={count} bars={s.byPlastic.slice(0, 6).map((c) => ({ key: c.key, label: c.label, value: c.count }))} />
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: 4 }}>Average cost by mold</h2>
        {s.avgCostByMold.length === 0 ? (
          <p className="muted">Shows up once purchases are recorded (Quick add with a price, or Business, Bought).</p>
        ) : (
          s.avgCostByMold.slice(0, 10).map((m) => (
            <div key={m.key} className="settings-row">
              <span>
                {m.label} <span className="faint">{m.purchases} bought</span>
              </span>
              <strong>{formatCents(m.avgCost)}</strong>
            </div>
          ))
        )}
      </section>

      {(s.mostBought.length > 0 || s.mostSold.length > 0) && (
        <section className="card two-lists">
          <div>
            <h2 style={{ marginBottom: 4 }}>Most bought</h2>
            {s.mostBought.slice(0, 5).map((c) => (
              <div key={c.key} className="settings-row">
                <span>{c.label}</span>
                <strong>{c.count}</strong>
              </div>
            ))}
            {!s.mostBought.length && <p className="faint">Nothing yet</p>}
          </div>
          <div>
            <h2 style={{ marginBottom: 4 }}>Most sold</h2>
            {s.mostSold.slice(0, 5).map((c) => (
              <div key={c.key} className="settings-row">
                <span>{c.label}</span>
                <strong>{c.count}</strong>
              </div>
            ))}
            {!s.mostSold.length && <p className="faint">Nothing yet</p>}
          </div>
        </section>
      )}
    </div>
  )
}
