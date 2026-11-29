// Building transaction rows. Recording only, no profit math here (that is
// src/domain/money, Phase 3a).
import { draft, todayIso } from './defaults'
import type { Draft, Uuid } from './types'

/** A purchase of one disc: one buy transaction plus its disc link. */
export function singleDiscBuy(
  discId: Uuid,
  amountCents: number,
  opts: { date?: string | null; notes?: string | null; counterparty?: string | null } = {},
): { tx: Draft<'transactions'>; link: Draft<'transaction_discs'> } {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) throw new Error('Amount must be whole cents, zero or more')
  const tx = draft('transactions', {
    type: 'buy',
    occurred_on: opts.date || todayIso(),
    amount_cents: amountCents,
    notes: opts.notes ?? null,
    counterparty: opts.counterparty ?? null,
  })
  const link = draft('transaction_discs', {
    transaction_id: tx.id,
    disc_id: discId,
    direction: 'in',
    allocated_cents: amountCents,
  })
  return { tx, link }
}
