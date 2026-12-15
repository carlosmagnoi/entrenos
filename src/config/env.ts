/** Configuração lida das variáveis de ambiente (somente chaves públicas). */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Aceita a chave nova (sb_publishable_...) ou a chave anon legada. Nunca use a service_role/secret.
const anonKey = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined))

export const env = {
  supabaseUrl: url?.trim() ?? '',
  supabaseAnonKey: anonKey?.trim() ?? '',
  // URL pública do app, incluindo a subpasta quando publicado no GitHub Pages (ex.: /entrenos)
  appUrl: ((import.meta.env.VITE_APP_URL as string | undefined) ||
    (typeof window !== 'undefined' ? window.location.origin + import.meta.env.BASE_URL : '')).replace(/\/$/, ''),
}

export const isSupabaseConfigured = Boolean(
  env.supabaseUrl && env.supabaseAnonKey && !env.supabaseUrl.includes('SEU-PROJETO') &&
    !env.supabaseAnonKey.includes('SUA_CHAVE'),
)
