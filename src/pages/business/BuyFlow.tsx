// Record a purchase: one disc or a whole lot, new discs or ones already in the
// collection (to add what he paid). Total, shipping, tax, then the split.
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { saveMoney, useMoney, useMoneyRefresh } from '../../data/money'
import { draft, newId } from '../../domain/defaults'
import { discTitle, inCollection } from '../../domain/discs'
import { formatCents } from '../../domain/money/format'
import { validateTransaction } from '../../domain/money/validate'
import type { Draft } from '../../domain/types'
import { Field } from '../../ui/Form'
import { useToast } from '../../ui/Toast'
import { AllocationEditor, useAllocation } from './Allocation'
import { cents, DateField, lastPlatform, MoneyField, NewDiscForm, PickDiscsSheet, PlatformSelect, today, usePlatforms } from './parts'

export function BuyFlow() {
  usePlatforms()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useMoneyRefresh()
  const money = useMoney()
  const [params] = useSearchParams()
  const [existingIds, setExistingIds] = useState<string[]>(() => (params.get('disc') ?? '').split(',').filter(Boolean))
  const [newDiscs, setNewDiscs] = useState<Draft<'discs'>[]>([])
  const [picking, setPicking] = useState(false)
  const [price, setPrice] = useState('')
  const [shipping, setShipping] = useState('')
  const [tax, setTax] = useState('')
  const [fees, setFees] = useState('')
  const [platformId, setPlatformId] = useState(() => lastPlatform('buy'))
  const [date, setDate] = useState(today())
  const [seller, setSeller] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [txId] = useState(newId)

  const existing = existingIds.map((id) => money.discById.get(id)).filter((d) => !!d)
  const items = useMemo(
    () => [
      ...existing.map((d) => ({ key: d.id, label: discTitle(d), weight: d.estimated_value_cents })),
      ...newDiscs.map((d) => ({ key: d.id, label: `${d.mold ?? 'New disc'} (new)`, weight: d.estimated_value_cents })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [existingIds.join(','), newDiscs, money.discs],
  )
  const priceC = cents(price)
  const alloc = useAllocation(priceC, items)
  const total = (priceC ?? 0) + (cents(shipping) ?? 0) + (cents(tax) ?? 0) + (cents(fees) ?? 0)
  const alreadyCosted = existing.filter((d) => money.ledger.discs.get(d.id)?.held === 'yes')

  if (!canWrite) return <p>You have view-only access.</p>

  async function save() {
    const platformName = money.platformById.get(platformId)?.name ?? null
    const tx = draft('transactions', {
      id: txId,
      type: 'buy',
      occurred_on: date,
      amount_cents: priceC ?? 0,
      shipping_paid_cents: cents(shipping) ?? 0,
      tax_cents: cents(tax) ?? 0,
      fees_cents: cents(fees) ?? 0,
      platform_id: platformId || null,
      counterparty: seller.trim() || null,
      notes: notes.trim() || null,
    })
    const lines = items.map((it, i) => ({ disc_id: it.key, direction: 'in' as const, allocated_cents: alloc.shares?.[i] ?? 0 }))
    const errs = validateTransaction(tx, lines)
    if (!alloc.ok && items.length > 1) errs.push('The split across discs needs to add up to the price')
    if ([priceC, cents(shipping), cents(tax), cents(fees)].some((v) => v == null)) errs.push('Check the dollar amounts')
    setErrors(errs)
    if (errs.length) return
    setBusy(true)
    try {
      lastPlatform('buy', platformId)
      const source = seller.trim() || platformName
      await saveMoney(adapter, {
        tx,
        lines,
        newDiscs: newDiscs.map((d) => ({ ...d, acquired_on: date, acquired_source_name: source, acquired_source_type: platformName === 'Local cash' ? 'individual' : null })),
        discPatches: existing.filter((d) => !d.acquired_on).map((d) => ({ id: d.id, patch: { acquired_on: date, acquired_source_name: d.acquired_source_name ?? source } })),
      })
      await refresh()
      toast({ text: `Purchase saved: ${items.length} disc${items.length === 1 ? '' : 's'}, ${formatCents(total)} all in.` })
      navigate(items.length === 1 && existing.length === 1 ? `/collection/${existing[0]!.id}` : '/business/ledger')
    } catch (e) {
      toast({ text: `Couldn't save: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/business" className="muted">
            ‹ Business
          </Link>
          <h1>Record a purchase</h1>
          <p>One disc or a whole lot.</p>
        </div>
      </header>

      <section className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>
            {items.length} disc{items.length === 1 ? '' : 's'}
          </strong>
          <button type="button" className="btn" onClick={() => setPicking(true)}>
            From collection
          </button>
        </div>
        {items.map((it) => (
          <div key={it.key} className="settings-row">
            <span>{it.label}</span>
            <button
              type="button"
              className="btn icon-btn sm"
              aria-label={`Remove ${it.label}`}
              onClick={() => {
                setExistingIds((ids) => ids.filter((x) => x !== it.key))
                setNewDiscs((ds) => ds.filter((x) => x.id !== it.key))
              }}
            >
              ✕
            </button>
          </div>
        ))}
        {alreadyCosted.length > 0 && (
          <p className="notice">
            {alreadyCosted.map(discTitle).join(', ')} already {alreadyCosted.length === 1 ? 'has' : 'have'} a purchase recorded. Saving uses this new cost.
          </p>
        )}
        <NewDiscForm onAdd={(d) => setNewDiscs((ds) => [...ds, d])} />
      </section>

      <section className="card form-grid">
        <div className="span-2">
          <MoneyField label={items.length > 1 ? 'Price for all of them' : 'Price'} value={price} onChange={setPrice} />
        </div>
        <MoneyField label="Shipping" value={shipping} onChange={setShipping} />
        <MoneyField label="Tax" value={tax} onChange={setTax} />
        <MoneyField label="Fees" value={fees} onChange={setFees} hint="Buyer fees, if any" />
        <DateField value={date} onChange={setDate} />
        <div className="span-2">
          <PlatformSelect platforms={money.platforms} value={platformId} onChange={setPlatformId} />
        </div>
        <Field label="Seller" htmlFor="seller" className="span-2">
          <input id="seller" className="input" value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="Store, event, or person (optional)" />
        </Field>
        <div className="span-2">
          <AllocationEditor total={priceC} items={items} alloc={alloc} valueLabel="By est. value" />
          {items.length > 1 && <p className="hint">Shipping, tax and fees are split the same way as the price.</p>}
        </div>
        <Field label="Notes" htmlFor="bnotes" className="span-2">
          <input id="bnotes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </section>

      <section className="card money-preview">
        <div>
          <span className="muted">All in</span>
          <strong>{formatCents(total)}</strong>
        </div>
        {items.length > 1 && (
          <div>
            <span className="muted">Per disc, about</span>
            <strong>{formatCents(Math.round(total / items.length))}</strong>
          </div>
        )}
      </section>

      {errors.length > 0 && (
        <div className="error" role="alert">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-primary btn-block" disabled={busy || !items.length} onClick={save}>
          {busy ? 'Saving...' : 'Save purchase'}
        </button>
      </div>

      <PickDiscsSheet
        open={picking}
        title="Which discs did you buy?"
        discs={money.discs.filter((d) => inCollection(d))}
        initial={existingIds}
        onClose={() => setPicking(false)}
        onDone={(ids) => {
          setExistingIds(ids)
          setPicking(false)
        }}
      />
    </div>
  )
}
