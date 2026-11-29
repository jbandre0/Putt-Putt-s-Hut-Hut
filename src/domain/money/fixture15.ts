// The 15-transaction example from fixture15.test.ts, shared so the testing
// tools in Settings can load it and the dashboard can be checked by eye.
// Hand math lives in the test file header.
import { mkDisc, type TxSpec } from './testkit'

export const FIXTURE_DISCS = [
  mkDisc('A', { intent: 'flip', status: 'sold' }),
  mkDisc('B', { intent: 'flip', status: 'sold' }),
  mkDisc('C', { intent: 'flip', status: 'sold' }),
  mkDisc('D', { intent: 'flip', status: 'traded' }),
  mkDisc('E', { intent: 'flip', status: 'sold' }),
  mkDisc('F', { intent: 'keeper', status: 'sold' }),
  mkDisc('G', { intent: 'flip', status: 'owned' }),
  mkDisc('H', { intent: 'flip', status: 'sold' }),
  mkDisc('I', { intent: 'flip', status: 'sold' }),
  mkDisc('J', { intent: 'flip', status: 'owned' }),
]

export const FIXTURE_SPECS: TxSpec[] = [
  { id: 'T1', type: 'buy', date: '2026-09-02', amount: 1800, shipPaid: 450, tax: 144, platform: 'ebay', in: { A: 1800 } },
  { id: 'T2', type: 'buy', date: '2026-09-05', amount: 4500, shipPaid: 900, platform: 'fb', in: { B: 1500, C: 1500, D: 1500 } },
  { id: 'T3', type: 'buy', date: '2026-09-10', amount: 1200, platform: 'local', in: { E: 1200 } },
  { id: 'T4', type: 'buy', date: '2026-09-12', amount: 2500, tax: 200, in: { F: 2500 } },
  { id: 'T5', type: 'sell', date: '2026-09-20', amount: 3499, shipCollected: 600, fees: 512, shipPaid: 535, platform: 'ebay', out: { A: 3499 } },
  { id: 'T6', type: 'sell', date: '2026-09-28', amount: 5000, fees: 250, shipPaid: 600, other: 100, platform: 'fb', out: { B: 2700, C: 2300 } },
  { id: 'T7', type: 'buy', date: '2026-10-03', amount: 2000, shipPaid: 500, platform: 'ebay', in: { G: 2000 } },
  { id: 'T8', type: 'trade', date: '2026-10-08', shipPaid: 400, out: { D: 2300 }, in: { I: 2300 } },
  { id: 'T9', type: 'sell', date: '2026-10-15', amount: 2000, platform: 'local', out: { E: 2000 } },
  { id: 'T10', type: 'sell', date: '2026-10-22', amount: 4000, shipCollected: 700, fees: 637, shipPaid: 725, platform: 'ebay', out: { G: 4000 } },
  { id: 'T11', type: 'refund', date: '2026-11-02', reverses: 'T10', amount: 4700, feesRefunded: 500, shipPaid: 725, in: { G: 4700 } },
  { id: 'T12', type: 'sell', date: '2026-11-10', amount: 4500, platform: 'fb', out: { F: 4500 } },
  { id: 'T13', type: 'sell', date: '2026-11-15', amount: 1500, platform: 'local', out: { H: 1500 } },
  { id: 'T14', type: 'sell', date: '2026-11-20', amount: 3000, shipCollected: 500, fees: 440, shipPaid: 500, platform: 'ebay', out: { I: 3000 } },
  { id: 'T15', type: 'refund', date: '2026-11-25', reverses: 'T14', amount: 500 },
]

