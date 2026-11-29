// Refund a sale: either the buyer sent discs back (they return to the
// collection at their old cost) or a partial refund where they keep them.
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { saveMoney, useMoney, useMoneyRefresh } from '../../data/money'
import { draft } from '../../domain/defaults'
import { discTitle } from '../../domain/discs'
import { allocate } from '../../domain/money/allocate'
import { centsToInput, formatCents } from '../../domain/money/format'
import { validateTransaction } from '../../domain/money/validate'
import { Field, Segmented } from '../../ui/Form'
import { useToast } from '../../ui/Toast'
import { cents, DateField, MoneyField, today } from './parts'

export function ReturnFlow() {
  const { id } = useParams()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useMoneyRefresh()
  const money = useMoney()
  const sale = money.transactions.find((t) => t.id === id)
  const saleLines = useMemo(() => money.lines.filter((l) => l.transaction_id === id && l.direction === 'out'), [money.lines, id])
  // Only discs whose last sale is this one can come back
  const returnable = saleLines.filter((l) => money.ledger.discs.get(l.disc_id)?.lastSale?.transactionId === id)
  const [mode, setMode] = useState<'return' | 'partial'>('return')
  const [chosen, setChosen] = useState<string[]>(() => returnable.map((l) => l.disc_id))
  const fullRefund = sale ? returnable.filter((l) => chosen.includes(l.disc_id)).reduce((a, l) => a + l.allocated_cents, 0) + (chosen.length === saleLines.length ? sale.shipping_collected_cents : 0) : 0
  const [amount, setAmount] = useState<string | null>(null)
  const [feesBack, setFeesBack] = useState('')
  const [returnShip, setReturnShip] = useState('')
  const [date, setDate] = useState(today())
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  if (money.isLoading) return <p className="muted pulse">Loading...</p>
  if (!sale || (sale.type !== 'sell' && sale.type !== 'trade')) return <p>Only sales can be refunded here. <Link to="/business/ledger">Ledger</Link></p>
  if (!canWrite) return <p>You have view-only access.</p>
  const amountText = amount ?? (mode === 'return' ? centsToInput(fullRefund) : '')

  async function save() {
    const amt = cents(amountText) ?? -1
    const picked = returnable.filter((l) => chosen.includes(l.disc_id))
    const shares = mode === 'return' && picked.length && amt >= 0 ? allocate(amt, picked.map((l) => l.allocated_cents)) : []
    const lines = mode === 'return' ? picked.map((l, i) => ({ disc_id: l.disc_id, direction: 'in' as const, allocated_cents: shares[i] ?? 0 })) : []
    const tx = draft('transactions', {
      type: 'refund',
      occurred_on: date,
      amount_cents: Math.max(0, amt),
      fees_refunded_cents: cents(feesBack) ?? 0,
      shipping_paid_cents: cents(returnShip) ?? 0,
      reverses_transaction_id: sale!.id,
      platform_id: sale!.platform_id,
      counterparty: sale!.counterparty,
      notes: notes.trim() || null,
    })
    const errs = validateTransaction(tx, lines, { type: sale!.type, lines: saleLines })
    if (amt < 0) errs.push('Enter the refund amount')
    if (mode === 'return' && !picked.length) errs.push('Pick the discs that came back')
    if (cents(feesBack) == null || cents(returnShip) == null) errs.push('Check the dollar amounts')
    setErrors(errs)
    if (errs.length) return
    setBusy(true)
    try {
      await saveMoney(adapter, { tx, lines })
      await refresh()
      toast({ text: mode === 'return' ? `Refund saved. ${picked.length} disc${picked.length === 1 ? ' is' : 's are'} back in the hut.` : 'Partial refund saved.' })
      navigate(`/business/tx/${sale!.id}`)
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
          <Link to={`/business/tx/${sale.id}`} className="muted">
            ‹ The sale
          </Link>
          <h1>Refund</h1>
          <p>
            Sale on {sale.occurred_on} for {formatCents(sale.amount_cents)}
          </p>
        </div>
      </header>

      <section className="card stack">
        <Segmented
          label="Refund type"
          value={mode}
          options={[
            { value: 'return', label: 'They sent it back' },
            { value: 'partial', label: 'They keep it' },
          ]}
          onChange={(m) => {
            setMode(m)
            setAmount(null)
          }}
        />
        {mode === 'return' &&
          (returnable.length ? (
            returnable.map((l) => {
              const d = money.discById.get(l.disc_id)
              const on = chosen.includes(l.disc_id)
              return (
                <label key={l.id} className="row" style={{ minHeight: 44 }}>
                  <input type="checkbox" checked={on} style={{ width: 22, height: 22 }} onChange={() => { setChosen(on ? chosen.filter((x) => x !== l.disc_id) : [...chosen, l.disc_id]); setAmount(null) }} />
                  {d ? discTitle(d) : 'Disc'} <span className="muted">sold for {formatCents(l.allocated_cents)}</span>
                </label>
              )
            })
          ) : (
            <p className="notice">Every disc from this sale has already come back.</p>
          ))}
      </section>

      <section className="card form-grid">
        <div className="span-2">
          <MoneyField label="Refunded to the buyer" value={amountText} onChange={setAmount} hint={mode === 'return' ? 'Prefilled with the price (and shipping if it all came back)' : 'What you sent back'} />
        </div>
        <MoneyField label="Fees credited back to you" value={feesBack} onChange={setFeesBack} />
        <MoneyField label="Return shipping you paid" value={returnShip} onChange={setReturnShip} />
        <DateField value={date} onChange={setDate} />
        <Field label="Notes" htmlFor="rnotes">
          <input id="rnotes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </section>

      {errors.length > 0 && (
        <div className="error" role="alert">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={save}>
          {busy ? 'Saving...' : 'Save refund'}
        </button>
      </div>
    </div>
  )
}
