import { useIsRestoring, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useReady } from './DataProvider'
import { startOfflineLoad } from './prefetch'

/**
 * Keeps the offline copy filled: after sign-in, when the connection returns,
 * and when the app is brought back to the front. Draws nothing.
 */
export function OfflineLoader() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  // Wait for the saved copy, so data that is still fresh isn't downloaded again
  const restoring = useIsRestoring()

  useEffect(() => {
    if (restoring) return
    const run = () => {
      if (navigator.onLine && document.visibilityState === 'visible') void startOfflineLoad(qc, adapter)
    }
    run()
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', run)
    return () => {
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [restoring, qc, adapter])

  return null
}
