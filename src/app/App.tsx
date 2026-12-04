import { QueryClientProvider } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { CACHE_MAX_AGE, persister, shouldPersist } from '../data/offline'
import { createAppQueryClient } from '../data/queryClient'
import { hasSupabase } from '../data/supabaseClient'
import { UpdatePrompt } from '../ui/UpdatePrompt'
import { lazy, useEffect, useState } from 'react'
import { Welcome, welcomeSeen } from '../pages/Welcome'
import { createHashRouter, RouterProvider } from 'react-router'
import { DataProvider, useData } from '../data/DataProvider'
import { OfflineLoader } from '../data/OfflineLoader'
import { Collection } from '../pages/collection/Collection'
import { DiscDetail } from '../pages/disc/DiscDetail'
import { DiscFormPage } from '../pages/disc/DiscFormPage'
import { QuickAdd } from '../pages/disc/QuickAdd'
import { ToastProvider } from '../ui/Toast'
import { Home } from '../pages/Home'
import { More, NotFound } from '../pages/Placeholders'
import { Settings } from '../pages/Settings'
import { SignIn } from '../pages/SignIn'
import { Layout } from './Layout'
import { watchSystemTheme } from './theme'

// Screens that load on demand, so the first visit downloads less.
const Bags = lazy(() => import('../pages/bags/Bags').then((m) => ({ default: m.Bags })))
const BagDetail = lazy(() => import('../pages/bags/BagDetail').then((m) => ({ default: m.BagDetail })))
const AuditHome = lazy(() => import('../pages/audit/Audit').then((m) => ({ default: m.AuditHome })))
const AuditRun = lazy(() => import('../pages/audit/Audit').then((m) => ({ default: m.AuditRun })))
const LocationView = lazy(() => import('../pages/audit/LocationView').then((m) => ({ default: m.LocationView })))
const Business = lazy(() => import('../pages/business/Business').then((m) => ({ default: m.Business })))
const BuyFlow = lazy(() => import('../pages/business/BuyFlow').then((m) => ({ default: m.BuyFlow })))
const SellFlow = lazy(() => import('../pages/business/SellFlow').then((m) => ({ default: m.SellFlow })))
const ListFlow = lazy(() => import('../pages/business/ListFlow').then((m) => ({ default: m.ListFlow })))
const TradeFlow = lazy(() => import('../pages/business/TradeFlow').then((m) => ({ default: m.TradeFlow })))
const ReturnFlow = lazy(() => import('../pages/business/ReturnFlow').then((m) => ({ default: m.ReturnFlow })))
const Ledger = lazy(() => import('../pages/business/Ledger').then((m) => ({ default: m.Ledger })))
const TxDetail = lazy(() => import('../pages/business/TxDetail').then((m) => ({ default: m.TxDetail })))
const Stats = lazy(() => import('../pages/collection/Stats').then((m) => ({ default: m.Stats })))
const Import = lazy(() => import('../pages/disc/Import').then((m) => ({ default: m.Import })))
const BatchPhotos = lazy(() => import('../pages/disc/BatchPhotos').then((m) => ({ default: m.BatchPhotos })))
const Backup = lazy(() => import('../pages/settings/Backup').then((m) => ({ default: m.Backup })))
const Molds = lazy(() => import('../pages/settings/Molds').then((m) => ({ default: m.Molds })))
const BusinessSettings = lazy(() => import('../pages/settings/BusinessSettings').then((m) => ({ default: m.BusinessSettings })))
const Locations = lazy(() => import('../pages/settings/Locations').then((m) => ({ default: m.Locations })))
const Wishlist = lazy(() => import('../pages/Wishlist').then((m) => ({ default: m.Wishlist })))

const queryClient = createAppQueryClient()

// HashRouter keeps deep links working on GitHub Pages (no server rewrites).
const router = createHashRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'collection', element: <Collection /> },
      { path: 'collection/new', element: <DiscFormPage key="new" /> },
      { path: 'collection/quick', element: <QuickAdd /> },
      { path: 'collection/stats', element: <Stats /> },
      { path: 'collection/photos', element: <BatchPhotos /> },
      { path: 'collection/import', element: <Import /> },
      { path: 'collection/:id', element: <DiscDetail /> },
      { path: 'collection/:id/edit', element: <DiscFormPage /> },
      { path: 'bags', element: <Bags /> },
      { path: 'bags/:id', element: <BagDetail /> },
      { path: 'audit', element: <AuditHome /> },
      { path: 'audit/:id', element: <AuditRun /> },
      { path: 'locations/:id', element: <LocationView /> },
      { path: 'business', element: <Business /> },
      { path: 'business/buy', element: <BuyFlow /> },
      { path: 'business/sell', element: <SellFlow /> },
      { path: 'business/list/:id', element: <ListFlow /> },
      { path: 'business/trade', element: <TradeFlow /> },
      { path: 'business/ledger', element: <Ledger /> },
      { path: 'business/tx/:id', element: <TxDetail /> },
      { path: 'business/tx/:id/refund', element: <ReturnFlow /> },
      { path: 'wishlist', element: <Wishlist /> },
      { path: 'settings', element: <Settings /> },
      { path: 'settings/locations', element: <Locations /> },
      { path: 'settings/backup', element: <Backup /> },
      { path: 'settings/molds', element: <Molds /> },
      { path: 'settings/business', element: <BusinessSettings /> },
      { path: 'more', element: <More /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

function Gate() {
  const { state, signOut } = useData()
  switch (state.status) {
    case 'loading':
      return <main className="spinner-screen pulse">Opening the hut...</main>
    case 'signed-out':
      return <SignIn />
    case 'error':
      return (
        <main className="auth-screen">
          <div className="auth-card">
            <h1>Something went sideways</h1>
            <p className="error">{state.message}</p>
            <button className="btn" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        </main>
      )
    case 'no-household':
      return (
        <main className="auth-screen">
          <div className="auth-card">
            <h1>Almost there</h1>
            <p className="muted">
              You're signed in as {state.email}, but this account isn't part of the household yet. Ask the owner to add
              you.
            </p>
            <button className="btn" onClick={() => signOut()}>
              Sign out
            </button>
          </div>
        </main>
      )
    case 'ready':
      return <Ready userId={state.session.userId} />
  }
}

function Ready({ userId }: { userId: string }) {
  const [welcomed, setWelcomed] = useState(() => welcomeSeen(userId))
  return (
    <>
      {/* On-device mode already has everything on the phone */}
      {hasSupabase && <OfflineLoader />}
      {welcomed ? <RouterProvider router={router} /> : <Welcome onDone={() => setWelcomed(true)} />}
    </>
  )
}

export function App() {
  useEffect(() => watchSystemTheme(), [])
  const inner = (
    <DataProvider>
      <ToastProvider>
        <Gate />
        <UpdatePrompt />
      </ToastProvider>
    </DataProvider>
  )
  // On-device mode already keeps everything locally; only Supabase needs the offline copy.
  if (!hasSupabase) return <QueryClientProvider client={queryClient}>{inner}</QueryClientProvider>
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: CACHE_MAX_AGE, buster: 'v1', dehydrateOptions: { shouldDehydrateQuery: shouldPersist } }}
    >
      {inner}
    </PersistQueryClientProvider>
  )
}
