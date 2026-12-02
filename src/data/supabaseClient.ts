import type { SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Where the signed-in session is kept in this browser. */
export const AUTH_STORAGE_KEY = 'pphh.auth'

/** True when a Supabase project is configured. Otherwise the app runs on-device. */
export const hasSupabase = Boolean(url && anonKey)

let client: Promise<SupabaseClient> | null = null

/** The Supabase client, loaded on first use so on-device mode never downloads it. */
export function getSupabase(): Promise<SupabaseClient> {
  if (!hasSupabase) return Promise.reject(new Error('Supabase is not configured'))
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Email + password only. No tokens arrive in the URL, which keeps
        // HashRouter and the iPhone home-screen app happy.
        detectSessionInUrl: false,
        storageKey: AUTH_STORAGE_KEY,
      },
    }),
  )
  return client
}
