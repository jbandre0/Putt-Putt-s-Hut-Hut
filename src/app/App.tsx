import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { CACHE_MAX_AGE, persister, shouldPersist } from '../data/offline'
import { hasSupabase } from '../data/supabaseClient'
import { UpdatePrompt } from '../ui/UpdatePrompt'
import { useEffect, useState } from 'react'
import { Welcome, welcomeSeen } from '../pages/Welcome'
import { createHashRouter, RouterProvider } from 'react-router'
import { DataProvider, useData } from '../data/DataProvider'
import { Collection } from '../pages/collection/Collection'
import { Stats } from '../pages/collection/Stats'
import { DiscDetail } from '../pages/disc/DiscDetail'
import { DiscFormPage } from '../pages/disc/DiscFormPage'
import { Locations } from '../pages/settings/Locations'
import { Backup } from '../pages/settings/Backup'
import { Molds } from '../pages/settings/Molds'
import { QuickAdd } from '../pages/disc/QuickAdd'
import { BatchPhotos } from '../pages/disc/BatchPhotos'
import { Import } from '../pages/disc/Import'
import { ToastProvider } from '../ui/Toast'
import { Home } from '../pages/Home'
import { More, NotFound } from '../pages/Placeholders'
import { Wishlist } from '../pages/Wishlist'
import { BusinessSettings } from '../pages/settings/BusinessSettings'
import { Business } from '../pages/business/Business'
import { BuyFlow } from '../pages/business/BuyFlow'
import { SellFlow } from '../pages/business/SellFlow'
import { ListFlow } from '../pages/business/ListFlow'
import { TradeFlow } from '../pages/business/TradeFlow'
import { ReturnFlow } from '../pages/business/ReturnFlow'
import { Ledger } from '../pages/business/Ledger'
import { TxDetail } from '../pages/business/TxDetail'
import { Bags } from '../pages/bags/Bags'
import { BagDetail } from '../pages/bags/BagDetail'
import { AuditHome, AuditRun } from '../pages/audit/Audit'
import { LocationView } from '../pages/audit/LocationView'
import { Settings } from '../pages/Settings'
import { SignIn } from '../pages/SignIn'
import { Layout } from './Layout'
import { watchSystemTheme } from './theme'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Keep data around long enough for the offline copy to be useful
      gcTime: CACHE_MAX_AGE,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
})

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
      return <div className="spinner-screen pulse">Opening the hut...</div>
    case 'signed-out':
      return <SignIn />
    case 'error':
      return (
        <div className="auth-screen">
          <div className="auth-card">
            <h1>Something went sideways</h1>
            <p className="error">{state.message}</p>
            <button className="btn" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        </div>
      )
    case 'no-household':
      return (
        <div className="auth-screen">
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
        </div>
      )
    case 'ready':
      return <Ready userId={state.session.userId} />
  }
}

function Ready({ userId }: { userId: string }) {
  const [welcomed, setWelcomed] = useState(() => welcomeSeen(userId))
  if (!welcomed) return <Welcome onDone={() => setWelcomed(true)} />
  return <RouterProvider router={router} />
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
