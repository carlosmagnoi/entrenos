import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, isSupabaseConfigured } from '@/config/env'

/**
 * Cliente Supabase do navegador. Usa APENAS a chave pública (anon).
 * Toda autorização é aplicada no banco via RLS e funções RPC.
 */
export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : (new Proxy({}, {
      get() {
        throw new Error('Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.')
      },
    }) as SupabaseClient)
