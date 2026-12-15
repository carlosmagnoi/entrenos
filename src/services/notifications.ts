import { supabase } from '@/lib/supabase'
import type { AppNotification } from '@/types/database'
import { unwrapList } from './base'

export const notificationService = {
  async list(limit = 100): Promise<AppNotification[]> {
    return unwrapList(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(limit))
  },
  async unreadCount(): Promise<number> {
    const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
    if (error) throw error
    return count ?? 0
  },
  async markRead(ids?: string[]): Promise<void> {
    const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids ?? null })
    if (error) throw error
  },
}
