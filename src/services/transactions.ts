import { supabase } from '@/lib/supabase'
import type { Transaction, TransactionType } from '@/types/database'
import { unwrap, unwrapList } from './base'

export interface TransactionFilters {
  groupIds: string[]
  from?: string
  to?: string
  type?: TransactionType | ''
  memberId?: string
}

export interface ManualTransactionInput {
  groupId: string
  type: Extract<TransactionType, 'expense' | 'payout' | 'adjustment_in' | 'adjustment_out'>
  amount: number
  occurredOn: string
  description: string
  memberId?: string | null
  contemplationId?: string | null
}

export const transactionService = {
  async list(f: TransactionFilters): Promise<Transaction[]> {
    if (f.groupIds.length === 0) return []
    let q = supabase.from('transactions').select('*').in('group_id', f.groupIds)
      .order('occurred_on', { ascending: false }).order('created_at', { ascending: false })
    if (f.from) q = q.gte('occurred_on', f.from)
    if (f.to) q = q.lte('occurred_on', f.to)
    if (f.type) q = q.eq('type', f.type)
    if (f.memberId) q = q.eq('member_id', f.memberId)
    return unwrapList(await q.limit(5000))
  },
  async register(input: ManualTransactionInput): Promise<Transaction> {
    return unwrap(await supabase.rpc('register_transaction', {
      p_group_id: input.groupId, p_type: input.type, p_amount: input.amount, p_occurred_on: input.occurredOn,
      p_description: input.description, p_member_id: input.memberId ?? null, p_contemplation_id: input.contemplationId ?? null,
    }).single())
  },
  async reverse(id: string, reason: string): Promise<void> {
    unwrap(await supabase.rpc('reverse_transaction', { p_transaction_id: id, p_reason: reason }))
  },
}
