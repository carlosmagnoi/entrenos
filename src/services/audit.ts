import { supabase } from '@/lib/supabase'
import type { AuditLog } from '@/types/database'
import { unwrapList } from './base'

export interface AuditFilters {
  groupId?: string
  entityType?: string
  from?: string
  to?: string
  limit?: number
}

export const auditService = {
  async list(f: AuditFilters = {}): Promise<AuditLog[]> {
    let q = supabase.from('audit_logs').select('*').order('created_at', { ascending: false })
    if (f.groupId) q = q.eq('group_id', f.groupId)
    if (f.entityType) q = q.eq('entity_type', f.entityType)
    if (f.from) q = q.gte('created_at', `${f.from}T00:00:00-03:00`)
    if (f.to) q = q.lte('created_at', `${f.to}T23:59:59-03:00`)
    return unwrapList(await q.limit(f.limit ?? 500))
  },
}
