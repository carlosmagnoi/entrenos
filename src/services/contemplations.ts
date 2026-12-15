import { supabase } from '@/lib/supabase'
import type { Contemplation } from '@/types/database'
import { unwrap, unwrapList } from './base'

export type ContemplationInput = Pick<Contemplation,
  'member_id' | 'period_number' | 'scheduled_date' | 'contemplated_on' | 'expected_amount' | 'status' | 'method' | 'notes'>

export const contemplationService = {
  async list(groupIds: string[]): Promise<Contemplation[]> {
    if (groupIds.length === 0) return []
    return unwrapList(await supabase.from('contemplations').select('*').in('group_id', groupIds)
      .order('scheduled_date', { ascending: true, nullsFirst: false }).order('created_at'))
  },
  async create(groupId: string, input: ContemplationInput): Promise<Contemplation> {
    return unwrap(await supabase.from('contemplations').insert({ ...input, group_id: groupId }).select('*').single())
  },
  async update(id: string, input: Partial<ContemplationInput>): Promise<Contemplation> {
    return unwrap(await supabase.from('contemplations').update(input).eq('id', id).select('*').single())
  },
  async cancel(id: string, reason: string): Promise<Contemplation> {
    return unwrap(await supabase.from('contemplations').update({ status: 'cancelled', cancelled_reason: reason }).eq('id', id).select('*').single())
  },
}
