// First-run screen: the personal note (stored in household settings, written
// by the giver in Settings or bootstrap.sql), then a short guided start.
import { useReady } from '../data/DataProvider'
import { useSettings } from '../data/hooks'
import { APP } from '../config'
import { BrandBadge } from '../ui/Brand'
import { Icon, type IconName } from '../ui/Icon'

const key = (userId: string) => `pphh.welcome.${userId}`

export function welcomeSeen(userId: string): boolean {
  try {
    return localStorage.getItem(key(userId)) === '1'
  } catch {
    return true
  }
}

export function setWelcomeSeen(userId: string, seen: boolean): void {
  try {
    if (seen) localStorage.setItem(key(userId), '1')
    else localStorage.removeItem(key(userId))
  } catch {
    // ignore
  }
}

const DEFAULT_NOTE = 'Welcome to the Hut. Every disc, every bag, every flip, all in one place.'

export function Welcome({ onDone }: { onDone: () => void }) {
  const { session } = useReady()
  const settings = useSettings()
  const note = settings.data?.welcome_note?.trim() || DEFAULT_NOTE

  const go = (hash: string) => {
    setWelcomeSeen(session.userId, true)
    window.location.hash = hash
    onDone()
  }
  const steps: Array<[string, string, string, IconName]> = [
    ['#/collection/quick', 'Add your discs', 'Type a mold, it fills in the rest. Enter for the next one.', 'plus'],
    ['#/collection/photos', 'Snap a pile of discs', 'Each photo becomes a draft to finish later.', 'grid'],
    ['#/bags', 'Build your first bag', 'See the flight chart and the holes in it.', 'bag'],
  ]

  return (
    <main className="auth-screen welcome">
      <div className="auth-card">
        <div className="brand-hero">
          <BrandBadge size={120} />
          <h1 className="wordmark">{APP.name}</h1>
        </div>
        <div className="card welcome-note">
          {settings.isLoading ? (
            <p className="muted pulse">...</p>
          ) : (
            note.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)
          )}
        </div>
        <h2>Where to start</h2>
        <div className="card more-list">
          {steps.map(([hash, title, desc, icon]) => (
            <a
              key={hash}
              href={hash}
              onClick={(e) => {
                e.preventDefault()
                go(hash)
              }}
            >
              <Icon name={icon} />
              <span>
                <span style={{ display: 'block' }}>{title}</span>
                <span className="faint" style={{ fontWeight: 500, fontSize: '0.85rem' }}>
                  {desc}
                </span>
              </span>
            </a>
          ))}
        </div>
        <button type="button" className="btn btn-block" onClick={() => go('#/')}>
          Just look around
        </button>
      </div>
    </main>
  )
}
