// Trade: discs out, discs in, a fair value on each. The outgoing discs count
// as sold at that value, the incoming ones as bought at that value.
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { saveMoney, useMoney, useMoneyRefresh } from '../../data/money'
import { draft, newId } from '../../domain/defaults'
import { discTitle, inCollection } from '../../domain/discs'
import { centsToInput, formatCents, parseDollars } from '../../domain/money/format'
import { validateTransaction } from '../../domain/money/validate'
import type { Draft } from '../../domain/types'
import { Field } from '../../ui/Form'
import { useToast } from '../../ui/Toast'
import { cents, DateField, MoneyField, NewDiscForm, PickDiscsSheet, today, usePlatforms } from './parts'

export function TradeFlow() {
  usePlatforms()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useMoneyRefresh()
  const money = useMoney()
  const [params] = useSearchParams()
  const [outIds, setOutIds] = useState<string[]>(() => (params.get('disc') ?? '').split(',').filter(Boolean))
  const [newIns, setNewIns] = useState<Draft<'discs'>[]>([])
  const [values, setValues] = useState<Record<string, string>>(() => {
    const d = money.discById.get(params.get('disc') ?? '')
    return d?.estimated_value_cents != null ? { [d.id]: centsToInput(d.estimated_value_cents) } : {}
  })
  const [picking, setPicking] = useState(false)
  const [shipping, setShipping] = useState('')
  const [date, setDate] = useState(today())
  const [who, setWho] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [txId] = useState(newId)

  const outs = outIds.map((id) => money.discById.get(id)).filter((d) => !!d)
  const val = (id: string) => parseDollars(values[id] ?? '')
  const sum = (ids: string[]) => ids.reduce((a, id) => a + (val(id) ?? 0), 0)
  const outSum = sum(outIds)
  const inSum = sum(newIns.map((d) => d.id))

  if (!canWrite) return <p>You have view-only access.</p>

  const valueInput = (id: string, label: string) => (
    <div key={id} className="alloc-row">
      <span className="disc-main">
        <span className="disc-title">{label}</span>
      </span>
      <div className="money-input sm">
        <span aria-hidden>$</span>
        <input className="input" inputMode="decimal" value={values[id] ?? ''} onChange={(e) => setValues({ ...values, [id]: e.target.value })} aria-label={`Fair value of ${label}`} />
      </div>
    </div>
  )

  async function save() {
    const tx = draft('transactions', {
      id: txId,
      type: 'trade',
      occurred_on: date,
      amount_cents: 0,
      shipping_paid_cents: cents(shipping) ?? 0,
      counterparty: who.trim() || null,
      notes: notes.trim() || null,
    })
    const lines = [
      ...outs.map((d) => ({ disc_id: d.id, direction: 'out' as const, allocated_cents: val(d.id) ?? 0 })),
      ...newIns.map((d) => ({ disc_id: d.id, direction: 'in' as const, allocated_cents: val(d.id) ?? 0 })),
    ]
    const errs = validateTransaction(tx, lines)
    if ([...outIds, ...newIns.map((d) => d.id)].some((id) => val(id) == null || Number.isNaN(val(id)))) errs.push('Give every disc a fair value')
    if (cents(shipping) == null) errs.push('Check the shipping amount')
    setErrors(errs)
    if (errs.length) return
    setBusy(true)
    try {
      await saveMoney(adapter, {
        tx,
        lines,
        newDiscs: newIns.map((d) => ({ ...d, acquired_on: date, acquired_source_type: 'trade', acquired_source_name: who.trim() || null, previous_owner: who.trim() || null })),
      })
      await refresh()
      toast({ text: 'Trade saved.' })
      navigate('/business/ledger')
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
          <h1>Trade</h1>
          <p>What went out, what came in, and what each was worth.</p>
        </div>
      </header>

      <section className="card stack" style={{ gap: 8 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>Going out</h2>
          <button type="button" className="btn" onClick={() => setPicking(true)}>
            Pick
          </button>
        </div>
        {outs.map((d) => valueInput(d.id, discTitle(d)))}
        {!outs.length && <p className="faint">Pick the discs you traded away.</p>}
      </section>

      <section className="card stack" style={{ gap: 8 }}>
        <h2>Coming in</h2>
        {newIns.map((d) => valueInput(d.id, `${d.mold ?? 'New disc'} (new)`))}
        <NewDiscForm onAdd={(d) => setNewIns((xs) => [...xs, d])} />
      </section>

      <section className="card form-grid">
        <MoneyField label="Shipping I paid" value={shipping} onChange={setShipping} />
        <DateField value={date} onChange={setDate} />
        <Field label="Traded with" htmlFor="who" className="span-2">
          <input id="who" className="input" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Optional" />
        </Field>
        <Field label="Notes" htmlFor="tnotes" className="span-2">
          <input id="tnotes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </section>

      {outIds.length > 0 && newIns.length > 0 && outSum !== inSum && (
        <p className="notice">
          Out is worth {formatCents(outSum)}, in is worth {formatCents(inSum)}. If cash changed hands, record it as its own sale or purchase so the
          numbers stay honest.
        </p>
      )}

      {errors.length > 0 && (
        <div className="error" role="alert">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={save}>
          {busy ? 'Saving...' : 'Save trade'}
        </button>
      </div>

      <PickDiscsSheet
        open={picking}
        title="Which discs went out?"
        discs={money.discs.filter((d) => inCollection(d) && !d.is_draft)}
        initial={outIds}
        onClose={() => setPicking(false)}
        onDone={(ids) => {
          setOutIds(ids)
          setPicking(false)
          setValues((v) => {
            const next = { ...v }
            for (const id of ids) {
              const d = money.discById.get(id)
              if (next[id] == null && d?.estimated_value_cents != null) next[id] = centsToInput(d.estimated_value_cents)
            }
            return next
          })
        }}
      />
    </div>
  )
}
