// Decides where data lives (Supabase or this device), handles sign-in, and
// hands the right adapter to the rest of the app.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '../domain/types'
import type { DataAdapter, Session } from './adapter'
import { LocalAdapter } from './localAdapter'
import { SupabaseAdapter } from './supabaseAdapter'
import { hasSupabase, supabase } from './supabaseClient'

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
  const sb = supabase()
  const { data } = await sb.auth.getSession()
  const user = data.session?.user
  if (!user) return { status: 'signed-out' }
  const { data: m, error } = await sb
    .from('household_members')
    .select('household_id, role, display_name')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  if (error) return { status: 'error', message: error.message }
  if (!m) return { status: 'no-household', email: user.email ?? null }
  const session: Session = {
    userId: user.id,
    email: user.email ?? null,
    householdId: m.household_id as string,
    role: m.role as Role,
    displayName: (m.display_name as string | null) ?? null,
  }
  return { status: 'ready', session, adapter: new SupabaseAdapter(sb, session.householdId) }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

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
    const { data: sub } = supabase().auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Defer so we never call Supabase from inside its own callback.
        setTimeout(() => loadSupabaseSession().then(set, (e: unknown) => set({ status: 'error', message: String(e) })), 0)
      }
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password })
    if (error) {
      throw new Error(
        /invalid login/i.test(error.message) ? "That email and password don't match. Try again?" : error.message,
      )
    }
  }, [])

  const signOut = useCallback(async () => {
    if (hasSupabase) await supabase().auth.signOut()
  }, [])

  const changePassword = useCallback(async (newPassword: string) => {
    const { error } = await supabase().auth.updateUser({ password: newPassword })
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

export function useCanWrite(): boolean {
  return useReady().session.role !== 'viewer'
}
