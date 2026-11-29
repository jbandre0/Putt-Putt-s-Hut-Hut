// React Query wrappers around the adapter. Query keys include the household
// so switching accounts never shows stale data from another household.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { HouseholdSettings, RowOf, TableName } from '../domain/types'
import { useReady } from './DataProvider'

export const keys = {
  rows: (hid: string, table: TableName) => ['rows', hid, table] as const,
  settings: (hid: string) => ['settings', hid] as const,
  members: (hid: string) => ['members', hid] as const,
}

export function useRows<T extends TableName>(table: T) {
  const { adapter } = useReady()
  return useQuery({
    queryKey: keys.rows(adapter.householdId, table),
    queryFn: () => adapter.list(table) as Promise<RowOf<T>[]>,
  })
}

export function useSettings() {
  const { adapter } = useReady()
  return useQuery({
    queryKey: keys.settings(adapter.householdId),
    queryFn: () => adapter.getSettings(),
  })
}

export function useMembers() {
  const { adapter } = useReady()
  return useQuery({
    queryKey: keys.members(adapter.householdId),
    queryFn: () => adapter.listMembers(),
  })
}

export function useUpdateSettings() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<Omit<HouseholdSettings, 'household_id'>>) => adapter.updateSettings(patch),
    onSuccess: (s) => qc.setQueryData(keys.settings(adapter.householdId), s),
  })
}

/** Invalidate every cached table after a bulk change (seed, import). */
export function useInvalidateAll() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries()
}
