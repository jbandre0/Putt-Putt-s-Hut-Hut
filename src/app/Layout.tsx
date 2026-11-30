import { Suspense } from 'react'
import { NavLink, Outlet, ScrollRestoration } from 'react-router'
import { useData, useReady } from '../data/DataProvider'
import { useOnline } from '../data/offline'
import { Icon, type IconName } from '../ui/Icon'
import { Brand } from '../ui/Brand'

const SIDEBAR: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/collection', label: 'Collection', icon: 'disc' },
  { to: '/bags', label: 'Bags', icon: 'bag' },
  { to: '/business', label: 'Business', icon: 'chart' },
  { to: '/audit', label: 'Inventory', icon: 'pin' },
  { to: '/wishlist', label: 'Wishlist', icon: 'heart' },
  { to: '/settings', label: 'Settings', icon: 'gear' },
]

const BOTTOM: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/collection', label: 'Collection', icon: 'disc' },
  { to: '/bags', label: 'Bags', icon: 'bag' },
  { to: '/business', label: 'Business', icon: 'chart' },
  { to: '/more', label: 'More', icon: 'more' },
]

export function Layout() {
  const { session } = useReady()
  const { mode } = useData()
  const who = session.displayName ?? session.email ?? (mode === 'local' ? 'This device' : 'Signed in')
  const online = useOnline()

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Main">
        <Brand />
        <nav>
          {SIDEBAR.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>
              <Icon name={l.icon} />
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="chip">{mode === 'local' ? 'On this device' : session.role}</span>
          <span>{who}</span>
        </div>
      </aside>

      <main className="main" id="main">
        {!online && mode === 'supabase' && (
          <div className="offline-banner" role="status">
            Offline. Showing what this phone saved last time. Changes are paused until you're back online.
          </div>
        )}
        <Suspense fallback={<p className="muted pulse">Loading...</p>}>
          <Outlet />
        </Suspense>
      </main>
      <ScrollRestoration />

      <nav className="bottom-nav" aria-label="Main">
        {BOTTOM.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'}>
            <Icon name={l.icon} size={24} />
            {l.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
