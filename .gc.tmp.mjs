import { QueryClient, QueryObserver } from '@tanstack/query-core'
const MAX = 2 ** 31 - 1
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000
console.log('30 days in ms:', THIRTY_DAYS, '| largest timer JS allows:', MAX, '| too big:', THIRTY_DAYS > MAX)
async function trial(label, gcTime) {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime } } })
  const key = ['rows', 'household', 'discs']
  const obs = new QueryObserver(qc, { queryKey: key, queryFn: async () => [{ id: 1 }], staleTime: 30_000 })
  const unsub = obs.subscribe(() => {})
  await new Promise((r) => setTimeout(r, 20))
  const before = !!qc.getQueryData(key)
  unsub() // leaving the page: nothing is watching this data anymore
  await new Promise((r) => setTimeout(r, 100))
  console.log(`${label}: data present while on the page=${before}, still kept 100ms after leaving the page=${!!qc.getQueryData(key)}`)
}
await trial('gcTime 30 days (what the app uses)', THIRTY_DAYS)
await trial('gcTime 20 days', 20 * 24 * 60 * 60 * 1000)
await trial('gcTime Infinity', Infinity)
