// Decides where data lives (Supabase or this device), handles sign-in, and
// hands the right adapter to the rest of the app.
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '../domain/types'
import type { DataAdapter, Session } from './adapter'
import { LocalAdapter } from './localAdapter'
import { SupabaseAdapter } from './supabaseAdapter'
import { AUTH_STORAGE_KEY, getSupabase, hasSupabase } from './supabaseClient'
import { clearPhotoCache } from './photoCache'
import { cancelOfflineLoad } from './prefetch'
import { clearPersistedCache, forgetMembership, parseStoredUser, recallMembership, rememberMembership, useOnline } from './offline'

type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'no-household'; email: string | null }
  | { status: 'error'; message: string }
  | { status: 'ready'; session: Session; adapter: DataAdapter }

interface DataContextValue {
  state: AuthState
  mode: 'local' | 'supabase'
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  changePassword(newPassword: string): Promise<void>
}

const DataContext = createContext<DataContextValue | null>(null)

async function loadSupabaseSession(): Promise<AuthState> {
  const sb = await getSupabase()
  const { data, error: sessionError } = await sb.auth.getSession()
  let user: { id: string; email: string | null } | null = data.session?.user
    ? { id: data.session.user.id, email: data.session.user.email ?? null }
    : null
  if (!user && (!navigator.onLine || sessionError?.name === 'AuthRetryableFetchError')) {
    // No connection, so an expired session cannot be refreshed and the library
    // reports nobody signed in. Use who was signed in last time.
    try {
      user = parseStoredUser(localStorage.getItem(AUTH_STORAGE_KEY))
    } catch {
      user = null
    }
  }
  if (!user) return { status: 'signed-out' }
  let m: { household_id: string; role: Role; display_name: string | null } | null = null
  try {
    const res = await sb.from('pphh_household_members').select('household_id, role, display_name').eq('user_id', user.id).limit(1).maybeSingle()
    if (res.error) throw new Error(res.error.message)
    m = res.data as typeof m
  } catch (e) {
    // Offline (or Supabase unreachable): use the membership from last time so
    // the saved data can still be shown.
    const cached = recallMembership(user.id)
    if (!cached) return { status: 'error', message: navigator.onLine ? String((e as Error).message) : "You're offline and this phone hasn't loaded the app before. Connect once, then it works offline." }
    m = { household_id: cached.householdId, role: cached.role, display_name: cached.displayName }
  }
  if (!m) return { status: 'no-household', email: user.email }
  rememberMembership({ userId: user.id, householdId: m.household_id, role: m.role, displayName: m.display_name })
  const session: Session = {
    userId: user.id,
    email: user.email,
    householdId: m.household_id,
    role: m.role,
    displayName: m.display_name ?? null,
  }
  return { status: 'ready', session, adapter: new SupabaseAdapter(sb, session.householdId) }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const qc = useQueryClient()

  useEffect(() => {
    let cancelled = false
    const set = (s: AuthState) => {
      if (!cancelled) setState(s)
    }

    if (!hasSupabase) {
      LocalAdapter.open()
        .then((adapter) =>
          set({
            status: 'ready',
            adapter,
            session: {
              userId: 'local',
              email: null,
              householdId: adapter.householdId,
              role: 'owner',
              displayName: null,
            },
          }),
        )
        .catch((e: unknown) => set({ status: 'error', message: String(e) }))
      return () => {
        cancelled = true
      }
    }

    loadSupabaseSession().then(set, (e: unknown) => set({ status: 'error', message: String(e) }))
    let unsubscribe = () => {}
    void getSupabase().then((sb) => {
      const { data: sub } = sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
          // Defer so we never call Supabase from inside its own callback.
          setTimeout(() => loadSupabaseSession().then(set, (e: unknown) => set({ status: 'error', message: String(e) })), 0)
        }
      })
      if (cancelled) sub.subscription.unsubscribe()
      else unsubscribe = () => sub.subscription.unsubscribe()
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await (await getSupabase()).auth.signInWithPassword({ email: email.trim(), password })
    if (error) {
      throw new Error(
        /invalid login/i.test(error.message) ? "That email and password don't match. Try again?" : error.message,
      )
    }
  }, [])

  const signOut = useCallback(async () => {
    if (hasSupabase) {
      cancelOfflineLoad()
      forgetMembership()
      // Empty memory first, or the next save would write the old data back
      qc.clear()
      await clearPersistedCache()
      await clearPhotoCache().catch(() => undefined)
      await (await getSupabase()).auth.signOut()
    }
  }, [qc])

  const changePassword = useCallback(async (newPassword: string) => {
    const { error } = await (await getSupabase()).auth.updateUser({ password: newPassword })
    if (error) throw new Error(error.message)
  }, [])

  const value = useMemo<DataContextValue>(
    () => ({ state, mode: hasSupabase ? 'supabase' : 'local', signIn, signOut, changePassword }),
    [state, signIn, signOut, changePassword],
  )
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}

/** Only valid below the signed-in gate (see App). */
export function useReady(): { session: Session; adapter: DataAdapter } {
  const { state } = useData()
  if (state.status !== 'ready') throw new Error('Not signed in')
  return state
}

/** Writes need an editor role and, for Supabase, a connection (offline is read only). */
export function useCanWrite(): boolean {
  const online = useOnline()
  return useReady().session.role !== 'viewer' && (online || !hasSupabase)
}
