import { QueryClient } from '@tanstack/react-query'

/**
 * Settings for the app's data cache.
 *
 * gcTime is Infinity on purpose. It is how long data is kept after no screen
 * is showing it, and the saved offline copy is made from this cache. A finite
 * "30 days" is more than the browser's longest timer (about 24.8 days), so it
 * silently became 1 millisecond: data was thrown away the moment you left a
 * screen, and the offline copy only held whatever the last screen used. The
 * offline copy still expires after 30 days (see CACHE_MAX_AGE in offline.ts),
 * and the data here is small, so keeping it for a session costs nothing.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: Infinity,
        retry: 1,
        refetchOnWindowFocus: true,
      },
    },
  })
}
