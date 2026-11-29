// Mark sold: under 30 seconds on a phone. Pick the disc (usually arrives
// pre-picked from the disc page), price, where, and the fee fills itself in.
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { saveMoney, useMoney, useMoneyRefresh } from '../../data/money'
import { draft, newId } from '../../domain/defaults'
import { discTitle, inCollection } from '../../domain/discs'
import { suggestedFee } from '../../domain/money/business'
import { centsToInput, formatCents } from '../../domain/money/format'
import { buildLedger } from '../../domain/money/ledger'
import { validateTransaction } from '../../domain/money/validate'
import type { Transaction, TransactionDisc } from '../../domain/types'
import { Field } from '../../ui/Form'
import { useToast } from '../../ui/Toast'
import { AllocationEditor, useAllocation } from './Allocation'
import { cents, DateField, lastPlatform, MoneyField, PickDiscsSheet, PlatformSelect, today, usePlatforms } from './parts'

export function SellFlow() {
  usePlatforms()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useMoneyRefresh()
  const money = useMoney()
  const [params] = useSearchParams()
  const [discIds, setDiscIds] = useState<string[]>(() => (params.get('disc') ?? '').split(',').filter(Boolean))
  const [picking, setPicking] = useState(false)
  const first = money.discById.get(discIds[0] ?? '')
  const [platformId, setPlatformId] = useState<string>(() => first?.listing_platform_id ?? lastPlatform('sell'))
  const [price, setPrice] = useState(() => (discIds.length === 1 && first?.list_price_cents != null ? centsToInput(first.list_price_cents) : ''))
  const [shipCollected, setShipCollected] = useState('')
  const [fee, setFee] = useState<string | null>(null) // null = use the suggestion
  const [shipPaid, setShipPaid] = useState('')
  const [other, setOther] = useState('')
  const [date, setDate] = useState(today())
  const [buyer, setBuyer] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [txId] = useState(newId)

  const discs = discIds.map((id) => money.discById.get(id)).filter((d) => !!d)
  const platform = money.platformById.get(platformId)
  const priceC = cents(price)
  const shipCollC = cents(shipCollected)
  const suggested = suggestedFee(platform, priceC ?? 0, shipCollC ?? 0)
  const feeText = fee ?? (suggested ? centsToInput(suggested) : '')
  const items = useMemo(
    () => discs.map((d) => ({ key: d.id, label: discTitle(d), weight: d.list_price_cents ?? d.estimated_value_cents ?? null })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [discIds.join(','), money.discs],
  )
  const alloc = useAllocation(priceC, items, true)

  const tx = draft('transactions', {
    id: txId,
    type: 'sell',
    occurred_on: date,
    amount_cents: priceC ?? 0,
    shipping_collected_cents: shipCollC ?? 0,
    fees_cents: cents(feeText) ?? 0,
    shipping_paid_cents: cents(shipPaid) ?? 0,
    other_costs_cents: cents(other) ?? 0,
    platform_id: platformId || null,
    counterparty: buyer.trim() || null,
    notes: notes.trim() || null,
  })
  const lines = discs.map((d, i) => ({ disc_id: d.id, direction: 'out' as const, allocated_cents: alloc.shares?.[i] ?? 0 }))

  // Preview: run the real engine with this sale added.
  const preview = useMemo(() => {
    if (!discs.length || priceC == null || !alloc.ok) return null
    const now = new Date().toISOString()
    const t = { ...tx, household_id: '', created_at: '9999', updated_at: now, deleted_at: null, version: 1 } as Transaction
    const ls = lines.map((l, i) => ({ ...l, id: `p${i}`, transaction_id: tx.id, household_id: '', created_at: `9999${i}`, updated_at: now, deleted_at: null, version: 1 }) as TransactionDisc)
    const ledger = buildLedger({ transactions: [...money.transactions, t], lines: [...money.lines, ...ls], discs: money.discs })
    const es = ledger.entries.filter((e) => e.transactionId === tx.id)
    const net = es.reduce((a, e) => a + e.netProceeds, 0)
    const unknown = es.some((e) => e.profit == null)
    const profit = es.reduce((a, e) => a + (e.profit ?? 0), 0)
    return { net, profit, unknown }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(tx), JSON.stringify(lines), money.transactions, money.lines, money.discs])

  if (!canWrite) return <p>You have view-only access.</p>

  async function save() {
    const errs = validateTransaction(tx, lines)
    if (!alloc.ok) errs.push('The split across discs needs to add up to the sale price')
    if ([priceC, shipCollC, cents(feeText), cents(shipPaid), cents(other)].some((v) => v == null)) errs.push('Check the dollar amounts')
    setErrors(errs)
    if (errs.length) return
    setBusy(true)
    try {
      lastPlatform('sell', platformId)
      await saveMoney(adapter, { tx, lines })
      await refresh()
      toast({ text: `Sold. ${preview && !preview.unknown ? `Profit ${formatCents(preview.profit)}.` : ''}` })
      navigate(discs.length === 1 ? `/collection/${discs[0]!.id}` : '/business')
    } catch (e) {
      toast({ text: `Couldn't save: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  const sellable = money.discs.filter((d) => inCollection(d) && !d.is_draft)

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/business" className="muted">
            ‹ Business
          </Link>
          <h1>Mark sold</h1>
        </div>
      </header>

      <section className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>{discs.length ? discs.map(discTitle).join(', ') : 'No disc picked'}</strong>
          <button type="button" className="btn" onClick={() => setPicking(true)}>
            {discs.length ? 'Change' : 'Pick discs'}
          </button>
        </div>
      </section>

      <section className="card form-grid">
        <div className="span-2">
          <MoneyField label={discs.length > 1 ? 'Sale price (all together)' : 'Sale price'} value={price} onChange={setPrice} autoFocus={discs.length > 0 && !price} />
        </div>
        <div className="span-2">
          <PlatformSelect platforms={money.platforms} value={platformId} onChange={(id) => { setPlatformId(id); setFee(null) }} />
        </div>
        <MoneyField label="Shipping buyer paid" value={shipCollected} onChange={setShipCollected} />
        <MoneyField label="Shipping I paid" value={shipPaid} onChange={setShipPaid} />
        <MoneyField
          label="Fees"
          value={feeText}
          onChange={(v) => setFee(v)}
          hint={platform && (platform.fee_bps || platform.fee_fixed_cents) ? `${platform.name} preset suggests ${formatCents(suggested)}` : platform ? `Set ${platform.name}'s fee in Settings to fill this in` : undefined}
        />
        <MoneyField label="Other costs" value={other} onChange={setOther} hint="Mailer, tape" />
        <DateField value={date} onChange={setDate} />
        <Field label="Buyer" htmlFor="buyer">
          <input id="buyer" className="input" value={buyer} onChange={(e) => setBuyer(e.target.value)} placeholder="Optional" />
        </Field>
        <div className="span-2">
          <AllocationEditor total={priceC} items={items} alloc={alloc} valueLabel="By list price" />
        </div>
        <Field label="Notes" htmlFor="notes" className="span-2">
          <input id="notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </section>

      {preview && (
        <section className="card money-preview">
          <div>
            <span className="muted">You keep</span>
            <strong>{formatCents(preview.net)}</strong>
          </div>
          <div>
            <span className="muted">Profit</span>
            <strong className={preview.unknown ? '' : preview.profit >= 0 ? 'pos' : 'neg'}>{preview.unknown ? 'Cost unknown' : formatCents(preview.profit)}</strong>
          </div>
        </section>
      )}

      {errors.length > 0 && (
        <div className="error" role="alert">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-primary btn-block" disabled={busy || !discs.length} onClick={save}>
          {busy ? 'Saving...' : 'Save sale'}
        </button>
      </div>

      <PickDiscsSheet
        open={picking}
        title="Which discs sold?"
        discs={sellable}
        initial={discIds}
        onClose={() => setPicking(false)}
        onDone={(ids) => {
          setDiscIds(ids)
          setPicking(false)
          const d = money.discById.get(ids[0] ?? '')
          if (ids.length === 1 && d?.list_price_cents != null && !price) setPrice(centsToInput(d.list_price_cents))
          if (d?.listing_platform_id && !platformId) setPlatformId(d.listing_platform_id)
        }}
      />
    </div>
  )
}
