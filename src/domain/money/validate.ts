// Checks a transaction before it is saved, so bad money never gets in.
// Returns plain-language problems; an empty list means it is fine.
import type { Draft, Transaction, TransactionDisc } from '../types'

type Tx = Pick<
  Draft<'transactions'>,
  | 'type'
  | 'amount_cents'
  | 'fees_cents'
  | 'shipping_paid_cents'
  | 'shipping_collected_cents'
  | 'tax_cents'
  | 'other_costs_cents'
  | 'fees_refunded_cents'
  | 'reverses_transaction_id'
  | 'occurred_on'
>
type Line = Pick<TransactionDisc, 'disc_id' | 'direction' | 'allocated_cents'>

const MONEY_FIELDS = [
  'amount_cents', 'fees_cents', 'shipping_paid_cents', 'shipping_collected_cents', 'tax_cents', 'other_costs_cents', 'fees_refunded_cents',
] as const

export function validateTransaction(tx: Tx, lines: Line[], original?: Pick<Transaction, 'type'> & { lines: Line[] }): string[] {
  const errs: string[] = []
  for (const f of MONEY_FIELDS) {
    const v = tx[f]
    if (!Number.isSafeInteger(v) || v < 0) errs.push(`${f.replace(/_cents$/, '').replace(/_/g, ' ')} must be zero or more, in whole cents`)
  }
  for (const l of lines) {
    if (!Number.isSafeInteger(l.allocated_cents) || l.allocated_cents < 0) errs.push('Each disc share must be zero or more, in whole cents')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.occurred_on)) errs.push('Pick a date')
  const ids = lines.map((l) => `${l.disc_id}:${l.direction}`)
  if (new Set(ids).size !== ids.length) errs.push('The same disc is listed twice')

  const ins = lines.filter((l) => l.direction === 'in')
  const outs = lines.filter((l) => l.direction === 'out')
  const sum = (ls: Line[]) => ls.reduce((a, l) => a + l.allocated_cents, 0)

  switch (tx.type) {
    case 'buy':
      if (!ins.length) errs.push('Add at least one disc to the purchase')
      if (outs.length) errs.push('A purchase only has discs coming in')
      if (ins.length && sum(ins) !== tx.amount_cents) errs.push(`Disc shares add up to ${sum(ins)} cents, but the price is ${tx.amount_cents}`)
      break
    case 'sell':
      if (!outs.length) errs.push('Add at least one disc to the sale')
      if (ins.length) errs.push('A sale only has discs going out')
      if (outs.length && sum(outs) !== tx.amount_cents) errs.push(`Disc shares add up to ${sum(outs)} cents, but the sale price is ${tx.amount_cents}`)
      break
    case 'trade':
      if (!outs.length) errs.push('Add the disc you traded away')
      if (!ins.length) errs.push('Add the disc you got')
      if (tx.amount_cents !== 0) errs.push('Trades use the fair value on each disc, not an amount. Record any cash as a separate sale or purchase')
      break
    case 'refund': {
      if (!tx.reverses_transaction_id || !original) {
        errs.push('A refund must point to the sale or purchase it reverses')
        break
      }
      if (original.type === 'refund') errs.push("A refund can't reverse another refund")
      const origDiscs = new Set(original.lines.filter((l) => l.direction === (original.type === 'buy' ? 'in' : 'out')).map((l) => l.disc_id))
      if (original.type === 'buy') {
        if (ins.length) errs.push('A purchase return sends discs back (out), not in')
      } else if (outs.length) {
        errs.push('A sale return brings discs back (in), not out')
      }
      for (const l of lines) if (!origDiscs.has(l.disc_id)) errs.push('A returned disc was not part of the original transaction')
      if (lines.length && sum(lines) !== tx.amount_cents) errs.push(`Disc shares add up to ${sum(lines)} cents, but the refund is ${tx.amount_cents}`)
      break
    }
  }
  return errs
}
