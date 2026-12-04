// What the phone has saved for use with no signal, shown in Settings.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useReady } from '../data/DataProvider'
import { useOnline } from '../data/offline'
import { offlineLoadStore, offlineStatus, startOfflineLoad, type OfflineStatus } from '../data/prefetch'

function when(at: number): string {
  const d = new Date(at)
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString()} ${time}`
}

export function OfflineCopyStatus() {
  const { adapter } = useReady()
  const qc = useQueryClient()
  const online = useOnline()
  const run = useSyncExternalStore(offlineLoadStore.subscribe, offlineLoadStore.snapshot)
  const running = run.endsWith('running')
  const [status, setStatus] = useState<OfflineStatus | null>(null)

  useEffect(() => {
    let stale = false
    const read = () => void offlineStatus(qc, adapter).then((s) => !stale && setStatus(s))
    read()
    // Count photos as they arrive
    const timer = running ? setInterval(read, 1000) : undefined
    return () => {
      stale = true
      clearInterval(timer)
    }
  }, [qc, adapter, run, running])

  if (!status) return null
  const photosLeft = status.photosTotal - status.photosSaved
  return (
    <>
      <div className="settings-row">
        <span className="muted">Data</span>
        <span>{status.dataComplete ? `Saved, as of ${when(status.updatedAt!)}` : running ? 'Saving...' : 'Not all saved yet'}</span>
      </div>
      <div className="settings-row">
        <span className="muted">Small photos</span>
        <span>{status.photosTotal === 0 ? 'None yet' : `${status.photosSaved} of ${status.photosTotal} saved`}</span>
      </div>
      {online && !running && (!status.dataComplete || photosLeft > 0) && (
        <div className="settings-row">
          <button type="button" className="btn" onClick={() => void startOfflineLoad(qc, adapter)}>
            Save now
          </button>
        </div>
      )}
    </>
  )
}
