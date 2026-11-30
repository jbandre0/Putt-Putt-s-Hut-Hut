// The money side of one disc: what it cost, its listing, every transaction
// it was part of, and the quick actions.
import { Link } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useMoney } from '../../data/money'
import { inCollection } from '../../domain/discs'
import { formatCents } from '../../domain/money/format'
import type { Disc } from '../../domain/types'
import { TYPE_LABEL } from '../business/Ledger'

export function DiscMoney({ disc }: { disc: Disc }) {
  const money = useMoney()
  const canWrite = useCanWrite()
  if (money.isLoading) return null
  const state = money.ledger.discs.get(disc.id)
  const myLines = money.lines.filter((l) => l.disc_id === disc.id)
  const txs = myLines
    .map((l) => ({ l, t: money.transactions.find((t) => t.id === l.transaction_id) }))
    .filter((x) => !!x.t)
    .sort((a, b) => a.t!.occurred_on.localeCompare(b.t!.occurred_on) || a.t!.created_at.localeCompare(b.t!.created_at))
  const entries = state?.entries ?? []
  const profit = entries.reduce((a, e) => a + (e.profit ?? 0), 0)
  const unknown = entries.some((e) => e.profit == null)
  const held = inCollection(disc)
  const listingPlatform = disc.listing_platform_id ? money.platformById.get(disc.listing_platform_id)?.name : null

  return (
    <section className="card">
      <h2 style={{ marginBottom: 4 }}>Money</h2>
      <div className="settings-row">
        <span className="muted">Cost</span>
        <span>
          {state?.held === 'yes' && state.basis != null ? (
            formatCents(state.basis)
          ) : state?.lastSale?.basis != null ? (
            `${formatCents(state.lastSale.basis)} (sold)`
          ) : held ? (
            canWrite ? <Link to={`/business/buy?disc=${disc.id}`}>Record what you paid</Link> : 'Not recorded'
          ) : (
            '·'
          )}
        </span>
      </div>
      {disc.status === 'listed' && (
        <div className="settings-row">
          <span className="muted">Listed</span>
          <span>
            {disc.list_price_cents != null ? formatCents(disc.list_price_cents) : 'No price'}
            {listingPlatform ? ` on ${listingPlatform}` : ''}
            {disc.listing_url && (
              <>
                {' · '}
                <a href={disc.listing_url} target="_blank" rel="noreferrer noopener">
                  open
                </a>
              </>
            )}
          </span>
        </div>
      )}
      {entries.length > 0 && (
        <div className="settings-row">
          <span className="muted">{disc.intent === 'keeper' ? 'Profit (from his collection)' : 'Profit'}</span>
          <strong className={unknown ? '' : profit >= 0 ? 'pos' : 'neg'}>{unknown ? 'Cost unknown' : formatCents(profit)}</strong>
        </div>
      )}
      {txs.map(({ l, t }) => (
        <Link key={l.id} to={`/business/tx/${t!.id}`} className="settings-row" style={{ color: 'inherit' }}>
          <span>
            {TYPE_LABEL[t!.type]} <span className="muted">{t!.occurred_on}</span>
          </span>
          <span>{t!.type === 'trade' ? `${formatCents(l.allocated_cents)} value` : formatCents(l.allocated_cents)}</span>
        </Link>
      ))}
      {canWrite && held && (
        <div className="row" style={{ flexWrap: 'wrap', marginTop: 10 }}>
          <Link to={`/business/list/${disc.id}`} className="btn" style={{ flex: 1 }}>
            {disc.status === 'listed' ? 'Edit listing' : 'List it'}
          </Link>
          <Link to={`/business/sell?disc=${disc.id}`} className="btn btn-primary" style={{ flex: 1 }}>
            Sold it
          </Link>
          <Link to={`/business/trade?disc=${disc.id}`} className="btn" style={{ flex: 1 }}>
            Traded it
          </Link>
        </div>
      )}
    </section>
  )
}
