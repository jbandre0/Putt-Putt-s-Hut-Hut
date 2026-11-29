// List a disc for sale: where, how much, link. Or take it off the market.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { useMoney, useMoneyRefresh } from '../../data/money'
import { discSubtitle, discTitle } from '../../domain/discs'
import { centsToInput, formatCents } from '../../domain/money/format'
import { Field } from '../../ui/Form'
import { useToast } from '../../ui/Toast'
import { cents, lastPlatform, MoneyField, PlatformSelect, today, usePlatforms } from './parts'

export function ListFlow() {
  usePlatforms()
  const { id } = useParams()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useMoneyRefresh()
  const money = useMoney()
  const d = money.discById.get(id ?? '')
  const [price, setPrice] = useState(() => (d?.list_price_cents != null ? centsToInput(d.list_price_cents) : ''))
  const [platformId, setPlatformId] = useState(() => d?.listing_platform_id ?? lastPlatform('list'))
  const [url, setUrl] = useState(d?.listing_url ?? '')
  const [date, setDate] = useState(() => (d?.listed_at ? d.listed_at.slice(0, 10) : today()))
  const [busy, setBusy] = useState(false)

  if (money.isLoading) return <p className="muted pulse">Loading...</p>
  if (!d) return <p>That disc isn't here. <Link to="/collection">Collection</Link></p>
  if (!canWrite) return <p>You have view-only access.</p>
  const basis = money.ledger.discs.get(d.id)?.basis
  const priceC = cents(price)

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to={`/collection/${d.id}`} className="muted">
            ‹ {discTitle(d)}
          </Link>
          <h1>{d.status === 'listed' ? 'Edit listing' : 'List for sale'}</h1>
          <p>{discSubtitle(d)}</p>
        </div>
      </header>
      <section className="card form-grid">
        <div className="span-2">
          <MoneyField label="Asking price" value={price} onChange={setPrice} autoFocus />
          {basis != null && priceC != null && priceC > 0 && (
            <p className="hint">You paid {formatCents(basis)} all in. Asking {formatCents(priceC - basis)} {priceC >= basis ? 'over' : 'under'} cost, before fees.</p>
          )}
        </div>
        <div className="span-2">
          <PlatformSelect platforms={money.platforms} value={platformId} onChange={setPlatformId} />
        </div>
        <Field label="Listing link" htmlFor="url" className="span-2">
          <input id="url" className="input" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." autoCapitalize="none" />
        </Field>
        <Field label="Listed on" htmlFor="ldate">
          <input id="ldate" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </section>
      <div className="form-actions stack" style={{ gap: 8 }}>
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={busy || priceC == null}
          onClick={async () => {
            setBusy(true)
            lastPlatform('list', platformId)
            await adapter.update('discs', d.id, {
              status: 'listed',
              intent: 'flip',
              list_price_cents: priceC || null,
              listing_platform_id: platformId || null,
              listing_url: url.trim() || null,
              listed_at: new Date(`${date}T12:00:00`).toISOString(),
            })
            await refresh()
            toast({ text: d.intent === 'keeper' ? 'Listed. It is now marked as a flip.' : 'Listed.' })
            navigate(`/collection/${d.id}`)
          }}
        >
          {d.status === 'listed' ? 'Save listing' : 'List it'}
        </button>
        {d.status === 'listed' && (
          <button
            type="button"
            className="btn btn-block"
            onClick={async () => {
              await adapter.update('discs', d.id, { status: 'owned' })
              await refresh()
              toast({ text: 'Taken off the market.' })
              navigate(`/collection/${d.id}`)
            }}
          >
            Take it off the market
          </button>
        )}
      </div>
    </div>
  )
}
