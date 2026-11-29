import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** True when a Supabase project is configured. Otherwise the app runs on-device. */
export const hasSupabase = Boolean(url && anonKey)

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!hasSupabase) throw new Error('Supabase is not configured')
  if (!client) {
    client = createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Email + password only. No tokens arrive in the URL, which keeps
        // HashRouter and the iPhone home-screen app happy.
        detectSessionInUrl: false,
        storageKey: 'pphh.auth',
      },
    })
  }
  return client
}
