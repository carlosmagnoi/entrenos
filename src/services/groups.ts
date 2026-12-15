import { supabase } from '@/lib/supabase'
import type { DirectoryEntry, FinancialSummary, Group, GroupMember, GroupRule, PaymentBoardEntry } from '@/types/database'
import { unwrap, unwrapList } from './base'

export type GroupInput = Pick<Group,
  'name' | 'description' | 'max_participants' | 'contribution_amount' | 'periodicity' | 'due_day' |
  'start_date' | 'duration_periods' | 'contemplation_method' | 'contemplation_notes' |
  'show_financial_summary' | 'show_payment_board'>

export interface MyGroup extends Group {
  my_member: GroupMember
}

export const groupService = {
  /** Grupos em que o usuário participa ou administra (RLS filtra no banco). */
  async listMine(userId: string): Promise<MyGroup[]> {
    const members = unwrapList<GroupMember & { groups: Group }>(
      await supabase.from('group_members').select('*, groups(*)').eq('user_id', userId).order('created_at', { ascending: false }),
    )
    return members
      .filter((m) => m.groups)
      .map(({ groups, ...m }) => ({ ...groups, my_member: m as GroupMember }))
  },

  async get(id: string): Promise<Group> {
    return unwrap(await supabase.from('groups').select('*').eq('id', id).single())
  },

  async create(ownerId: string, input: GroupInput): Promise<Group> {
    return unwrap(await supabase.from('groups').insert({ ...input, owner_id: ownerId }).select('*').single())
  },

  async update(id: string, input: Partial<GroupInput>): Promise<Group> {
    return unwrap(await supabase.from('groups').update(input).eq('id', id).select('*').single())
  },

  async setArchived(id: string, archived: boolean): Promise<Group> {
    return unwrap(await supabase.from('groups').update({ status: archived ? 'archived' : 'active' }).eq('id', id).select('*').single())
  },

  async directory(groupId: string): Promise<DirectoryEntry[]> {
    return unwrapList(await supabase.rpc('group_directory', { p_group_id: groupId }))
  },

  async financialSummary(groupId: string): Promise<FinancialSummary | null> {
    const rows = unwrapList<FinancialSummary>(await supabase.rpc('group_financial_summary', { p_group_id: groupId }))
    return rows[0] ?? null
  },

  async paymentBoard(groupId: string): Promise<PaymentBoardEntry[]> {
    return unwrapList(await supabase.rpc('group_payment_board', { p_group_id: groupId }))
  },

  async rules(groupId: string): Promise<GroupRule[]> {
    return unwrapList(await supabase.from('group_rules').select('*').eq('group_id', groupId).order('version', { ascending: false }))
  },

  async publishRules(groupId: string, title: string, content: string, changeNote?: string): Promise<GroupRule> {
    return unwrap(await supabase.rpc('publish_group_rules', {
      p_group_id: groupId, p_title: title, p_content: content, p_change_note: changeNote ?? null,
    }).single())
  },

  async generateContributions(groupId: string): Promise<{ schedules_created: number; contributions_created: number }> {
    const rows = unwrapList<{ schedules_created: number; contributions_created: number }>(
      await supabase.rpc('generate_contributions', { p_group_id: groupId }),
    )
    return rows[0] ?? { schedules_created: 0, contributions_created: 0 }
  },
}

export async function getMyMembership(groupId: string, userId: string): Promise<GroupMember | null> {
  return unwrap(await supabase.from('group_members').select('*').eq('group_id', groupId).eq('user_id', userId).maybeSingle())
}
