import { supabase } from '@/lib/supabase'
import type { ContributionSchedule, ContributionView, Payment, PaymentMethod } from '@/types/database'
import { unwrap, unwrapList } from './base'

export interface ContributionFilters {
  groupIds?: string[]
  memberId?: string
  from?: string
  to?: string
}

export const contributionService = {
  async list(filters: ContributionFilters = {}): Promise<ContributionView[]> {
    let q = supabase.from('contributions_view').select('*').order('due_date').order('member_name')
    if (filters.groupIds) q = q.in('group_id', filters.groupIds.length ? filters.groupIds : ['00000000-0000-0000-0000-000000000000'])
    if (filters.memberId) q = q.eq('member_id', filters.memberId)
    if (filters.from) q = q.gte('due_date', filters.from)
    if (filters.to) q = q.lte('due_date', filters.to)
    return unwrapList(await q.limit(5000))
  },
  async schedules(groupId: string): Promise<ContributionSchedule[]> {
    return unwrapList(await supabase.from('contribution_schedules').select('*').eq('group_id', groupId).order('period_number'))
  },
  async cancel(id: string, reason: string): Promise<void> {
    unwrap(await supabase.rpc('cancel_contribution', { p_contribution_id: id, p_reason: reason }))
  },
  async updateAmount(id: string, amount: number, reason: string): Promise<void> {
    unwrap(await supabase.rpc('update_contribution_amount', { p_contribution_id: id, p_amount: amount, p_reason: reason }))
  },
  async updateNotes(id: string, notes: string): Promise<void> {
    unwrap(await supabase.rpc('update_contribution_notes', { p_contribution_id: id, p_notes: notes }))
  },
}

export interface ConfirmPaymentInput {
  contributionId: string
  amount: number
  paidOn: string
  method: PaymentMethod
  notes?: string
  receiptDocumentId?: string | null
}

export const paymentService = {
  async list(filters: { groupIds?: string[]; contributionId?: string; memberId?: string } = {}): Promise<Payment[]> {
    let q = supabase.from('payments').select('*').order('paid_on', { ascending: false })
    if (filters.groupIds) q = q.in('group_id', filters.groupIds.length ? filters.groupIds : ['00000000-0000-0000-0000-000000000000'])
    if (filters.contributionId) q = q.eq('contribution_id', filters.contributionId)
    if (filters.memberId) q = q.eq('member_id', filters.memberId)
    return unwrapList(await q.limit(5000))
  },
  /** Confirmação explícita e auditada (RPC valida permissão e valores no banco). */
  async confirm(input: ConfirmPaymentInput): Promise<Payment> {
    return unwrap(await supabase.rpc('confirm_payment', {
      p_contribution_id: input.contributionId,
      p_amount: input.amount,
      p_paid_on: input.paidOn,
      p_method: input.method,
      p_notes: input.notes ?? null,
      p_receipt_document_id: input.receiptDocumentId ?? null,
    }).single())
  },
  async reverse(id: string, reason: string): Promise<void> {
    unwrap(await supabase.rpc('reverse_payment', { p_payment_id: id, p_reason: reason }))
  },
}
