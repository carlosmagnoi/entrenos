import { supabase } from '@/lib/supabase'
import type { AccountStatus, AdminGroupRow, Plan, PlatformStats, Profile, Subscription, SubscriptionStatus } from '@/types/database'
import { unwrap, unwrapList } from './base'

export const superadminService = {
  async stats(): Promise<PlatformStats | null> {
    const rows = unwrapList<PlatformStats>(await supabase.rpc('admin_platform_stats'))
    return rows[0] ?? null
  },
  async users(): Promise<Profile[]> {
    return unwrapList(await supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(2000))
  },
  async groups(): Promise<AdminGroupRow[]> {
    return unwrapList(await supabase.rpc('admin_list_groups'))
  },
  async subscriptions(): Promise<Subscription[]> {
    return unwrapList(await supabase.from('subscriptions').select('*').order('created_at', { ascending: false }).limit(2000))
  },
  async setAccountStatus(userId: string, status: AccountStatus, reason: string): Promise<void> {
    unwrap(await supabase.rpc('admin_set_account_status', { p_user_id: userId, p_status: status, p_reason: reason }))
  },
  async updateSubscription(userId: string, planCode: string, status: SubscriptionStatus,
    customGroups: number | null, customParticipants: number | null, notes: string): Promise<void> {
    unwrap(await supabase.rpc('admin_update_subscription', {
      p_user_id: userId, p_plan_code: planCode, p_status: status,
      p_custom_max_groups: customGroups, p_custom_max_participants: customParticipants, p_notes: notes,
    }))
  },
  async plans(): Promise<Plan[]> {
    return unwrapList(await supabase.from('plans').select('*').order('sort_order'))
  },
  async updatePlan(code: string, patch: Partial<Pick<Plan, 'name' | 'description' | 'max_groups' | 'max_participants' | 'price_monthly' | 'is_active' | 'features'>>): Promise<void> {
    unwrap(await supabase.from('plans').update(patch).eq('code', code))
  },
}
