// One transaction: the money, the discs, refunds against it, history, and
// edit / refund / delete / restore.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { useOnline } from '../../data/offline'
import { deleteTransaction, restoreTransaction, syncStatuses, useMoney, useMoneyRefresh } from '../../data/money'
import { discTitle } from '../../domain/discs'
import { centsToInput, formatCents } from '../../domain/money/format'
import { Field } from '../../ui/Form'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'
import { TYPE_LABEL } from './Ledger'
import { cents, DateField, MoneyField, PlatformSelect } from './parts'

function MoneyRow({ k, v, minus }: { k: string; v: number; minus?: boolean }) {
  if (!v) return null
  return (
    <div className="settings-row">
      <span className="muted">{k}</span>
      <span>
        {minus ? '−' : ''}
        {formatCents(v)}
      </span>
    </div>
  )
}

export function TxDetail() {
  const { id } = useParams()
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const toast = useToast()
  const refresh = useMoneyRefresh()
  const money = useMoney()
  const [editing, setEditing] = useState(false)
  const all = useQuery({
    queryKey: ['tx-with-deleted', adapter.householdId, id],
    queryFn: async () => {
      const [txs, lines] = await Promise.all([adapter.list('transactions', { includeDeleted: true }), adapter.list('transaction_discs', { includeDeleted: true })])
      return { tx: txs.find((t) => t.id === id) ?? null, lines: lines.filter((l) => l.transaction_id === id) }
    },
  })
  const history = useQuery({ queryKey: ['history', 'transactions', id], queryFn: () => adapter.history('transactions', id!) })

  const online = useOnline()

  // Until the full record arrives (or with no signal), show the saved copy
  const tx = all.data ? all.data.tx : money.transactions.find((t) => t.id === id)
  if ((!tx && all.isLoading) || money.isLoading) return <p className="muted pulse">Loading...</p>
  if (!tx) return <p>That transaction isn't here. <Link to="/business/ledger">Ledger</Link></p>

  const lines = (all.data?.lines ?? money.lines.filter((l) => l.transaction_id === tx.id)).filter((l) => tx.deleted_at || !l.deleted_at)
  const entries = money.ledger.entries.filter((e) => e.transactionId === tx.id)
  const refunds = money.transactions.filter((t) => t.reverses_transaction_id === tx.id)
  const original = tx.reverses_transaction_id ? money.transactions.find((t) => t.id === tx.reverses_transaction_id) : null
  const warnings = money.ledger.warnings.filter((w) => w.transactionId === tx.id)
  const net = entries.reduce((a, e) => a + e.netProceeds, 0)
  const profitKnown = entries.length > 0 && entries.every((e) => e.profit != null)
  const profit = entries.reduce((a, e) => a + (e.profit ?? 0), 0)

  return (
    <div className="stack">
      <Link to="/business/ledger" className="muted">
        ‹ Ledger
      </Link>
      <header>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1>
            {TYPE_LABEL[tx.type]} {tx.type !== 'trade' && formatCents(tx.amount_cents)}
          </h1>
          <span className={`tx-badge tx-${tx.type}`}>{tx.occurred_on}</span>
        </div>
        <p className="muted">
          {[tx.platform_id ? money.platformById.get(tx.platform_id)?.name : null, tx.counterparty].filter(Boolean).join(' · ') || 'No platform or person noted'}
        </p>
        {tx.deleted_at && <p className="notice">Deleted {new Date(tx.deleted_at).toLocaleDateString()}. It doesn't count anywhere until restored.</p>}
      </header>

      {warnings.map((w, i) => (
        <p key={i} className="notice">
          {w.message}
        </p>
      ))}

      <section className="card">
        <h2 style={{ marginBottom: 4 }}>Discs</h2>
        {lines.map((l) => {
          const d = money.discById.get(l.disc_id)
          const e = entries.find((x) => x.discId === l.disc_id)
          return (
            <Link key={l.id} to={`/collection/${l.disc_id}`} className="settings-row" style={{ color: 'inherit' }}>
              <span>
                {l.direction === 'in' ? 'In: ' : 'Out: '}
                {d ? discTitle(d) : 'Disc'}
              </span>
              <span className="disc-side">
                <span>{formatCents(l.allocated_cents)}</span>
                {e && <span className={`flight ${e.profit == null ? '' : e.profit >= 0 ? 'pos' : 'neg'}`}>{e.profit == null ? 'cost unknown' : `profit ${formatCents(e.profit)}`}</span>}
              </span>
            </Link>
          )
        })}
        {lines.length === 0 && <p className="muted">No discs (a partial refund).</p>}
      </section>

      <section className="card">
        <h2 style={{ marginBottom: 4 }}>Money</h2>
        <MoneyRow k={tx.type === 'refund' ? 'Refunded to buyer' : 'Price'} v={tx.amount_cents} />
        <MoneyRow k="Shipping collected" v={tx.shipping_collected_cents} />
        <MoneyRow k="Fees" v={tx.fees_cents} minus={tx.type !== 'buy'} />
        <MoneyRow k="Fees credited back" v={tx.fees_refunded_cents} />
        <MoneyRow k="Shipping paid" v={tx.shipping_paid_cents} minus={tx.type !== 'buy'} />
        <MoneyRow k="Tax" v={tx.tax_cents} />
        <MoneyRow k="Other costs" v={tx.other_costs_cents} minus={tx.type !== 'buy'} />
        {entries.length > 0 && (
          <>
            <div className="settings-row">
              <strong>{tx.type === 'refund' ? 'Net effect' : 'You kept'}</strong>
              <strong>{formatCents(net)}</strong>
            </div>
            <div className="settings-row">
              <strong>Profit</strong>
              <strong className={profitKnown ? (profit >= 0 ? 'pos' : 'neg') : ''}>{profitKnown ? formatCents(profit) : 'Cost unknown'}</strong>
            </div>
          </>
        )}
        {tx.type === 'buy' && (
          <div className="settings-row">
            <strong>All in</strong>
            <strong>{formatCents(tx.amount_cents + tx.shipping_paid_cents + tx.tax_cents + tx.fees_cents + tx.other_costs_cents)}</strong>
          </div>
        )}
        {tx.notes && <p className="muted" style={{ marginTop: 8 }}>{tx.notes}</p>}
      </section>

      {(refunds.length > 0 || original) && (
        <section className="card">
          <h2 style={{ marginBottom: 4 }}>{original ? 'Refund of' : 'Refunds'}</h2>
          {original && (
            <Link to={`/business/tx/${original.id}`} className="settings-row" style={{ color: 'inherit' }}>
              <span>
                {TYPE_LABEL[original.type]} on {original.occurred_on}
              </span>
              <span>{formatCents(original.amount_cents)}</span>
            </Link>
          )}
          {refunds.map((r) => (
            <Link key={r.id} to={`/business/tx/${r.id}`} className="settings-row" style={{ color: 'inherit' }}>
              <span>Refund on {r.occurred_on}</span>
              <span>{formatCents(r.amount_cents)}</span>
            </Link>
          ))}
        </section>
      )}

      {canWrite && !tx.deleted_at && (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {(tx.type === 'sell' || tx.type === 'trade') && (
            <Link to={`/business/tx/${tx.id}/refund`} className="btn" style={{ flex: 1 }}>
              Refund or return
            </Link>
          )}
          <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setEditing(true)}>
            Edit
          </button>
          <button
            type="button"
            className="btn btn-danger"
            style={{ flex: 1 }}
            onClick={async () => {
              if (refunds.length && !confirm('This sale has refunds. Deleting it leaves those refunds pointing at nothing. Delete anyway?')) return
              const undo = await deleteTransaction(adapter, tx, money.lines)
              await refresh()
              await all.refetch()
              toast({ text: 'Deleted. It stays in the history.', action: { label: 'Undo', run: async () => { await undo(); await refresh(); await all.refetch() } } })
            }}
          >
            Delete
          </button>
        </div>
      )}
      {canWrite && tx.deleted_at && (
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => {
            await restoreTransaction(adapter, tx.id)
            await refresh()
            await all.refetch()
            toast({ text: 'Restored.' })
          }}
        >
          Restore
        </button>
      )}

      <section className="card">
        <h2 style={{ marginBottom: 4 }}>History</h2>
        <div className="settings-row">
          <span className="muted">Entered</span>
          <span>{new Date(tx.created_at).toLocaleString()}</span>
        </div>
        {tx.updated_at !== tx.created_at && (
          <div className="settings-row">
            <span className="muted">Last changed</span>
            <span>{new Date(tx.updated_at).toLocaleString()} (version {tx.version})</span>
          </div>
        )}
        {!online && !history.data && <p className="muted">The full change history needs a connection.</p>}
        {(history.data ?? []).map((h, i) => (
          <div key={i} className="settings-row">
            <span className="muted">{h.action.replace('_', ' ')}</span>
            <span>{new Date(h.at).toLocaleString()}</span>
          </div>
        ))}
      </section>

      <Sheet open={editing} title="Edit transaction" onClose={() => setEditing(false)}>
        {editing && <EditTx txId={tx.id} onDone={() => { setEditing(false); void all.refetch(); navigate(`/business/tx/${tx.id}`, { replace: true }) }} />}
      </Sheet>
    </div>
  )
}

/** Details are always editable; money too when there is a single disc (no split to redo). */
function EditTx({ txId, onDone }: { txId: string; onDone: () => void }) {
  const { adapter } = useReady()
  const money = useMoney()
  const refresh = useMoneyRefresh()
  const toast = useToast()
  const tx = money.transactions.find((t) => t.id === txId)!
  const lines = money.lines.filter((l) => l.transaction_id === txId)
  const single = lines.length === 1 && (tx.type === 'buy' || tx.type === 'sell')
  const [date, setDate] = useState(tx.occurred_on)
  const [platformId, setPlatformId] = useState(tx.platform_id ?? '')
  const [who, setWho] = useState(tx.counterparty ?? '')
  const [notes, setNotes] = useState(tx.notes ?? '')
  const [amount, setAmount] = useState(centsToInput(tx.amount_cents))
  const [fees, setFees] = useState(centsToInput(tx.fees_cents))
  const [shipPaid, setShipPaid] = useState(centsToInput(tx.shipping_paid_cents))
  const [shipColl, setShipColl] = useState(centsToInput(tx.shipping_collected_cents))
  const [tax, setTax] = useState(centsToInput(tx.tax_cents))
  const [busy, setBusy] = useState(false)

  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const vals = [amount, fees, shipPaid, shipColl, tax].map(cents)
        if (single && vals.some((v) => v == null)) return toast({ text: 'Check the dollar amounts.' })
        setBusy(true)
        await adapter.update('transactions', tx.id, {
          occurred_on: date,
          platform_id: platformId || null,
          counterparty: who.trim() || null,
          notes: notes.trim() || null,
          ...(single
            ? { amount_cents: vals[0]!, fees_cents: vals[1]!, shipping_paid_cents: vals[2]!, shipping_collected_cents: vals[3]!, tax_cents: vals[4]! }
            : {}),
        })
        if (single && vals[0] !== lines[0]!.allocated_cents) await adapter.update('transaction_discs', lines[0]!.id, { allocated_cents: vals[0]! })
        await syncStatuses(adapter, lines.map((l) => l.disc_id))
        await refresh()
        setBusy(false)
        toast({ text: 'Saved. The old version is kept in the history.' })
        onDone()
      }}
    >
      <DateField value={date} onChange={setDate} />
      <PlatformSelect platforms={money.platforms} value={platformId} onChange={setPlatformId} />
      <Field label={tx.type === 'buy' ? 'Seller' : 'Buyer or person'} htmlFor="ewho">
        <input id="ewho" className="input" value={who} onChange={(e) => setWho(e.target.value)} />
      </Field>
      {single ? (
        <>
          <MoneyField label="Price" value={amount} onChange={setAmount} />
          <MoneyField label="Fees" value={fees} onChange={setFees} />
          <MoneyField label="Shipping paid" value={shipPaid} onChange={setShipPaid} />
          {tx.type === 'sell' && <MoneyField label="Shipping collected" value={shipColl} onChange={setShipColl} />}
          {tx.type === 'buy' && <MoneyField label="Tax" value={tax} onChange={setTax} />}
        </>
      ) : (
        <p className="hint">Amounts on multi-disc transactions can't be edited here. Delete it and enter it again to change the split.</p>
      )}
      <Field label="Notes" htmlFor="enotes">
        <input id="enotes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <button className="btn btn-primary" disabled={busy}>
        Save
      </button>
    </form>
  )
}
