// Every transaction, newest first, with filters and the tax-time CSV.
import { useQuery } from '@tanstack/react-query'
import Papa from 'papaparse'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useReady } from '../../data/DataProvider'
import { useMoney } from '../../data/money'
import { discTitle } from '../../domain/discs'
import { transactionCsvRows, TX_CSV_HEADERS } from '../../domain/money/business'
import { formatCents } from '../../domain/money/format'
import { buildLedger } from '../../domain/money/ledger'
import type { Transaction, TransactionType } from '../../domain/types'
import { saveFile } from '../../lib/download'
import { EmptyState } from '../../ui/EmptyState'
import { today } from './parts'

export const TYPE_LABEL: Record<TransactionType, string> = { buy: 'Bought', sell: 'Sold', trade: 'Trade', refund: 'Refund' }

export function Ledger() {
  const { adapter } = useReady()
  const money = useMoney()
  const [type, setType] = useState<TransactionType | 'all'>('all')
  const [platform, setPlatform] = useState('')
  const [q, setQ] = useState('')
  const [showDeleted, setShowDeleted] = useState(false)
  const deleted = useQuery({
    queryKey: ['rows-with-deleted', adapter.householdId, 'transactions'],
    queryFn: async () => (await adapter.list('transactions', { includeDeleted: true })).filter((t) => t.deleted_at),
    enabled: showDeleted,
  })
  const deletedLines = useQuery({
    queryKey: ['rows-with-deleted', adapter.householdId, 'transaction_discs'],
    queryFn: () => adapter.list('transaction_discs', { includeDeleted: true }),
    enabled: showDeleted,
  })

  const linesByTx = useMemo(() => {
    const m = new Map<string, typeof money.lines>()
    for (const l of showDeleted ? (deletedLines.data ?? money.lines) : money.lines) m.set(l.transaction_id, [...(m.get(l.transaction_id) ?? []), l])
    return m
  }, [money.lines, deletedLines.data, showDeleted])
  const profitByTx = useMemo(() => {
    const m = new Map<string, { profit: number; unknown: boolean }>()
    for (const e of money.ledger.entries) {
      const cur = m.get(e.transactionId) ?? { profit: 0, unknown: false }
      if (e.profit == null) cur.unknown = true
      else cur.profit += e.profit
      m.set(e.transactionId, cur)
    }
    return m
  }, [money.ledger])

  const all: Transaction[] = useMemo(
    () => [...money.transactions, ...(showDeleted ? (deleted.data ?? []) : [])].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at)),
    [money.transactions, deleted.data, showDeleted],
  )
  const rows = all.filter((t) => {
    if (type !== 'all' && t.type !== type) return false
    if (platform && t.platform_id !== platform) return false
    if (q.trim()) {
      const hay = [t.counterparty, t.notes, ...(linesByTx.get(t.id) ?? []).map((l) => money.discById.get(l.disc_id)?.mold)].join(' ').toLowerCase()
      if (!q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false
    }
    return true
  })

  async function exportCsv() {
    const txs = showDeleted ? all : money.transactions
    const lines = showDeleted ? (deletedLines.data ?? money.lines) : money.lines
    const ledger = buildLedger({ transactions: money.transactions, lines: money.lines, discs: money.discs })
    const data = transactionCsvRows(txs, lines, money.discById, money.platformById, ledger)
    const csv = Papa.unparse({ fields: [...TX_CSV_HEADERS], data })
    await saveFile(new Blob([csv], { type: 'text/csv' }), `pphh-transactions-${today()}.csv`)
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/business" className="muted">
            ‹ Business
          </Link>
          <h1>Ledger</h1>
          <p>{money.transactions.length} transactions</p>
        </div>
        <button type="button" className="btn" onClick={exportCsv} disabled={!money.transactions.length}>
          CSV
        </button>
      </header>

      <div className="chip-row scroll" role="group" aria-label="Type" style={{ marginBottom: 0 }}>
        {(['all', 'buy', 'sell', 'trade', 'refund'] as const).map((t) => (
          <button key={t} type="button" className="filter-chip" aria-pressed={type === t} onClick={() => setType(t)}>
            {t === 'all' ? 'All' : TYPE_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="row">
        <input className="input" type="search" placeholder="Search disc, person, note" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search transactions" />
        <select className="select select-sm" value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Platform">
          <option value="">Any platform</option>
          {money.platforms.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <label className="row muted" style={{ minHeight: 40 }}>
        <input type="checkbox" checked={showDeleted} onChange={(e) => setShowDeleted(e.target.checked)} style={{ width: 20, height: 20 }} />
        Show deleted (history)
      </label>

      {rows.length === 0 ? (
        <EmptyState icon="list" title="Nothing here">
          No transactions match.
        </EmptyState>
      ) : (
        <div className="card ledger-list">
          {rows.map((t) => {
            const ls = linesByTx.get(t.id) ?? []
            const names = ls.map((l) => {
              const d = money.discById.get(l.disc_id)
              return `${l.direction === 'in' ? '+' : '−'} ${d ? discTitle(d) : 'disc'}`
            })
            const p = profitByTx.get(t.id)
            return (
              <Link key={t.id} to={`/business/tx/${t.id}`} className={`ledger-row ${t.deleted_at ? 'deleted' : ''}`}>
                <span className={`tx-badge tx-${t.type}`}>{TYPE_LABEL[t.type]}</span>
                <span className="disc-main">
                  <span className="disc-title">{names.join(', ') || (t.type === 'refund' ? 'Partial refund' : 'No discs')}</span>
                  <span className="disc-sub">
                    {t.occurred_on}
                    {t.platform_id ? ` · ${money.platformById.get(t.platform_id)?.name ?? ''}` : ''}
                    {t.counterparty ? ` · ${t.counterparty}` : ''}
                    {t.deleted_at ? ' · deleted' : ''}
                  </span>
                </span>
                <span className="disc-side">
                  <strong>{t.type === 'trade' ? 'Trade' : formatCents(t.amount_cents)}</strong>
                  {p && !t.deleted_at && <span className={`flight ${p.unknown ? '' : p.profit >= 0 ? 'pos' : 'neg'}`}>{p.unknown ? 'cost unknown' : `${p.profit >= 0 ? '+' : ''}${formatCents(p.profit)}`}</span>}
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
