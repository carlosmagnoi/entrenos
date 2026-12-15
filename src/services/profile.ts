import { supabase } from '@/lib/supabase'
import type { AccountLimits, Plan, Profile, Subscription } from '@/types/database'
import { unwrap, unwrapList } from './base'

export const profileService = {
  async getMine(userId: string): Promise<Profile | null> {
    return unwrap(await supabase.from('profiles').select('*').eq('id', userId).maybeSingle())
  },
  async update(userId: string, patch: Pick<Profile, 'full_name' | 'phone'>): Promise<void> {
    unwrap(await supabase.from('profiles').update(patch).eq('id', userId))
  },
  async limits(): Promise<AccountLimits | null> {
    const rows = unwrapList<AccountLimits>(await supabase.rpc('get_account_limits'))
    return rows[0] ?? null
  },
  async subscription(userId: string): Promise<Subscription | null> {
    return unwrap(await supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle())
  },
  async plans(): Promise<Plan[]> {
    return unwrapList(await supabase.from('plans').select('*').order('sort_order'))
  },
}

/** Nomes de perfis visíveis ao usuário (RLS limita aos permitidos). */
export async function profileNames(ids: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))]
  if (unique.length === 0) return {}
  const rows = unwrapList<{ id: string; full_name: string; email: string | null }>(
    await supabase.from('profiles').select('id, full_name, email').in('id', unique),
  )
  return Object.fromEntries(rows.map((r) => [r.id, r.full_name || r.email || 'Usuário']))
}
