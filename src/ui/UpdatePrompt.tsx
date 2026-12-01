// When a new version is deployed, offer a reload instead of swapping the app
// out from under him mid-edit.
import { useRegisterSW } from 'virtual:pwa-register/react'

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Check for a new version every hour while the app is open
      if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000)
    },
  })
  if (!needRefresh) return null
  return (
    <div className="toast-region update-region" role="status">
      <div className="toast">
        <span>A new version of the Hut is ready.</span>
        <button type="button" className="toast-action" onClick={() => void updateServiceWorker(true)}>
          Reload
        </button>
        <button type="button" className="toast-action ghost" onClick={() => setNeedRefresh(false)}>
          Later
        </button>
      </div>
    </div>
  )
}
