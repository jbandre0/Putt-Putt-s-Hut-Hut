// The business at a glance. Every number comes from the tested money engine
// (src/domain/money); this page only arranges it.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useSettings } from '../../data/hooks'
import { useMoney } from '../../data/money'
import { discTitle } from '../../domain/discs'
import { rundownLines } from '../../domain/money/business'
import { formatCents, formatCentsShort } from '../../domain/money/format'
import { businessKpis, byMold, byMonth, byPlatform, inventoryKpis, presetRange, sellThrough, staleListings, type DateRange } from '../../domain/money/kpis'
import { ColumnChart, RankChart } from '../../ui/BarChart'
import { EmptyState } from '../../ui/EmptyState'
import { Icon } from '../../ui/Icon'
import { today, usePlatforms } from './parts'

type Preset = 'month' | '30d' | 'ytd' | 'all' | 'custom'
const PRESET_LABEL: Record<Preset, string> = { month: 'This month', '30d': 'Last 30 days', ytd: 'This year', all: 'All time', custom: 'Custom' }
const RANGE_KEY = 'pphh.business.range'

const pct = (x: number | null) => (x == null ? '·' : `${Math.round(x * 100)}%`)
const monthLabel = (key: string) => {
  const [y, m] = key.split('-')
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString('en-US', { month: 'short' }) + (key.endsWith('-01') ? ` ${y!.slice(2)}` : '')
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'pos' | 'neg' }) {
  return (
    <div className="card kpi">
      <span className="kpi-label">{label}</span>
      <span className={`kpi-value ${tone ?? ''}`}>{value}</span>
      {sub && <span className="faint" style={{ fontSize: '0.8rem' }}>{sub}</span>}
    </div>
  )
}

export function Business() {
  usePlatforms()
  const money = useMoney()
  const settings = useSettings()
  const canWrite = useCanWrite()
  const [preset, setPresetState] = useState<Preset>(() => {
    try {
      return (localStorage.getItem(RANGE_KEY) as Preset) || 'month'
    } catch {
      return 'month'
    }
  })
  const [custom, setCustom] = useState<DateRange>({ from: `${today().slice(0, 4)}-01-01`, to: today() })
  const setPreset = (p: Preset) => {
    setPresetState(p)
    try {
      localStorage.setItem(RANGE_KEY, p)
    } catch {
      // ignore
    }
  }
  const range: DateRange = preset === 'custom' ? custom : presetRange(preset, today())

  const k = useMemo(() => businessKpis(money.ledger.entries, range), [money.ledger, range.from, range.to])
  const inv = useMemo(() => inventoryKpis(money.discs, money.ledger), [money.discs, money.ledger])
  const stale = useMemo(() => staleListings(money.discs, settings.data?.stale_listing_days ?? 30, today()), [money.discs, settings.data])
  const months = useMemo(() => byMonth(money.ledger.entries, preset === 'all' || preset === 'custom' ? range : presetRange('all', today())).slice(-12), [money.ledger, preset, range.from, range.to])
  const platforms = useMemo(() => byPlatform(money.ledger.entries, range), [money.ledger, range.from, range.to])
  const molds = useMemo(() => byMold(money.ledger.entries, range, money.discById).slice(0, 6), [money.ledger, range.from, range.to, money.discById])
  const st = sellThrough(money.ledger.entries, range, inv.flipCount)
  const cardName = settings.data?.summary_card_name || 'The Rundown'

  if (money.isLoading) return <p className="muted pulse">Counting the money...</p>

  const actions = canWrite && (
    <div className="quick-actions">
      <Link to="/business/buy" className="btn">
        <Icon name="basket" size={18} /> Bought
      </Link>
      <Link to="/business/sell" className="btn btn-primary">
        <Icon name="dollar" size={18} /> Sold
      </Link>
      <Link to="/business/trade" className="btn">
        <Icon name="stack" size={18} /> Trade
      </Link>
      <Link to="/business/ledger" className="btn">
        <Icon name="list" size={18} /> Ledger
      </Link>
    </div>
  )

  if (!money.transactions.length) {
    return (
      <div className="stack">
        <header className="page-header">
          <h1>Business</h1>
        </header>
        {actions}
        <EmptyState icon="chart" title="The register is quiet">
          Nothing bought or sold yet. Record a purchase or a sale and the dashboard fills itself in.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <h1>Business</h1>
          <p>{PRESET_LABEL[preset]}{preset === 'custom' ? `: ${range.from} to ${range.to}` : ''}</p>
        </div>
      </header>

      <div className="chip-row scroll" role="group" aria-label="Date range" style={{ marginBottom: 0 }}>
        {(Object.keys(PRESET_LABEL) as Preset[]).map((p) => (
          <button key={p} type="button" className="filter-chip" aria-pressed={preset === p} onClick={() => setPreset(p)}>
            {PRESET_LABEL[p]}
          </button>
        ))}
      </div>
      {preset === 'custom' && (
        <div className="row">
          <input className="input" type="date" aria-label="From" value={custom.from ?? ''} onChange={(e) => setCustom({ ...custom, from: e.target.value || null })} />
          <span className="faint">to</span>
          <input className="input" type="date" aria-label="To" value={custom.to ?? ''} onChange={(e) => setCustom({ ...custom, to: e.target.value || null })} />
        </div>
      )}

      <section className="card rundown">
        <h2>{cardName}</h2>
        {rundownLines(k, PRESET_LABEL[preset], { staleCount: stale.length, listedCount: inv.listedCount, inventoryAtCost: inv.inventoryAtCost }).map((l) => (
          <p key={l}>{l}</p>
        ))}
      </section>

      {actions}

      <section className="kpis">
        <Tile label="Profit" value={formatCents(k.realizedProfit)} tone={k.realizedProfit >= 0 ? 'pos' : 'neg'} sub={`Margin ${pct(k.margin)} · ROI ${pct(k.roi)}`} />
        <Tile label="Discs sold" value={String(k.discsSold)} sub={k.personalCollectionSales ? `${k.personalCollectionSales} from his collection` : k.tradeSales ? `${k.tradeSales} by trade` : undefined} />
        <Tile label="Revenue" value={formatCentsShort(k.revenue)} sub={`Cost of discs ${formatCentsShort(k.cogs)}`} />
        <Tile label="Fees" value={formatCentsShort(k.fees)} sub={`Shipping net ${formatCentsShort(k.shippingNet)}`} />
        <Tile label="In stock at cost" value={formatCentsShort(inv.inventoryAtCost)} sub={`${inv.flipCount} flips${inv.flipsWithUnknownCost ? `, ${inv.flipsWithUnknownCost} cost unknown` : ''}`} />
        <Tile label="Est. value (guess)" value={inv.estimatedCount ? formatCentsShort(inv.estimatedValue) : '·'} sub={inv.estimatedCount ? `${inv.estimatedCount} discs estimated` : 'No estimates yet'} />
        <Tile label="Listed" value={String(inv.listedCount)} sub={stale.length ? `${stale.length} stale` : 'None stale'} />
        <Tile label="Days to sell" value={k.avgDaysToSell == null ? '·' : String(Math.round(k.avgDaysToSell))} sub={`Sell-through ${pct(st)}`} />
      </section>

      {(k.unknownCostSales > 0 || k.refundAdjustments !== 0) && (
        <p className="hint">
          {k.unknownCostSales > 0 && `${k.unknownCostSales} sale${k.unknownCostSales === 1 ? '' : 's'} (${formatCents(k.unknownCostNetProceeds)} kept) had no purchase price recorded, so ${k.unknownCostSales === 1 ? 'it is' : 'they are'} left out of profit. `}
          {k.refundAdjustments !== 0 && `Refunds beyond the sale price: ${formatCents(k.refundAdjustments)}.`}
        </p>
      )}

      {money.ledger.warnings.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 6 }}>Needs a look</h2>
          {money.ledger.warnings.slice(0, 5).map((w, i) => (
            <Link key={i} to={`/business/tx/${w.transactionId}`} className="settings-row" style={{ color: 'inherit' }}>
              <span>{w.message}</span>
              <span aria-hidden>›</span>
            </Link>
          ))}
        </section>
      )}

      {months.length > 0 && (
        <section className="card">
          <h2>Profit by month</h2>
          <ColumnChart bars={months.map((m) => ({ key: m.key, label: monthLabel(m.key), value: m.profit, detail: `${m.discsSold} sold, revenue ${formatCentsShort(m.revenue)}` }))} />
        </section>
      )}

      {platforms.length > 0 && (
        <section className="card">
          <h2>Profit by platform</h2>
          <RankChart
            unit="Platform"
            bars={platforms.map((p) => ({ key: p.key, label: p.key === 'none' ? 'Trades and other' : (money.platformById.get(p.key)?.name ?? 'Removed platform'), value: p.profit, detail: `${p.discsSold} sold` }))}
          />
        </section>
      )}

      {molds.length > 0 && (
        <section className="card">
          <h2>Best molds</h2>
          <RankChart
            unit="Mold"
            bars={molds.map((m) => {
              const [brand, mold] = m.key.split('|')
              return { key: m.key, label: mold || 'Unknown', value: m.profit, detail: `${brand ? `${brand}, ` : ''}${m.discsSold} sold` }
            })}
          />
        </section>
      )}

      {stale.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 6 }}>Listed a while ({settings.data?.stale_listing_days ?? 30}+ days)</h2>
          {stale.slice(0, 8).map(({ disc, daysListed }) => (
            <Link key={disc.id} to={`/collection/${disc.id}`} className="settings-row" style={{ color: 'inherit' }}>
              <span>
                {discTitle(disc)} <span className="muted">{disc.list_price_cents != null ? formatCentsShort(disc.list_price_cents) : ''}</span>
              </span>
              <span className="chip">{daysListed} days</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
