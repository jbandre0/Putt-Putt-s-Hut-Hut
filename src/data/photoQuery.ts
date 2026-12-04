import type { DataAdapter } from './adapter'

/** How a stored photo is looked up. Shared so it can be tested without a screen. */
export function photoUrlQuery(adapter: Pick<DataAdapter, 'householdId' | 'photos'>, path: string) {
  return {
    queryKey: ['photo-url', adapter.householdId, path] as const,
    queryFn: () => adapter.photos.url(path),
    // By default a lookup waits for a connection before it runs. A saved photo
    // needs none, so waiting left an empty box offline. Run regardless: the
    // photo store uses the saved copy, or fails and shows "unavailable".
    networkMode: 'always' as const,
    // Try again for the real picture once the connection is back
    refetchOnReconnect: true,
    staleTime: 50 * 60 * 1000, // signed links last 60 minutes
    gcTime: 55 * 60 * 1000,
    retry: 1,
  }
}
