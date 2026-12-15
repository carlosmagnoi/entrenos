import { supabase } from '@/lib/supabase'
import type { GroupInvitation, GroupMember, InvitationPreview, MemberRole, MemberStatus } from '@/types/database'
import { unwrap, unwrapList } from './base'

export type MemberInput = Pick<GroupMember, 'display_name' | 'email' | 'phone' | 'quota_number' | 'joined_at' | 'notes' | 'is_contributor'>

export const memberService = {
  async list(groupId: string): Promise<GroupMember[]> {
    return unwrapList(await supabase.from('group_members').select('*').eq('group_id', groupId)
      .order('quota_number', { ascending: true, nullsFirst: false }).order('display_name'))
  },
  async create(groupId: string, input: MemberInput): Promise<GroupMember> {
    return unwrap(await supabase.from('group_members').insert({ ...input, group_id: groupId }).select('*').single())
  },
  async update(id: string, input: Partial<MemberInput>): Promise<GroupMember> {
    return unwrap(await supabase.from('group_members').update(input).eq('id', id).select('*').single())
  },
  async setStatus(id: string, status: MemberStatus, reason: string, cancelFuture = true): Promise<void> {
    unwrap(await supabase.rpc('set_member_status', { p_member_id: id, p_status: status, p_reason: reason, p_cancel_future: cancelFuture }))
  },
  async setRole(id: string, role: MemberRole): Promise<void> {
    unwrap(await supabase.rpc('set_member_role', { p_member_id: id, p_role: role }))
  },
}

export const invitationService = {
  async list(groupId: string): Promise<GroupInvitation[]> {
    return unwrapList(await supabase.from('group_invitations').select('*').eq('group_id', groupId).order('created_at', { ascending: false }))
  },
  async create(memberId: string, email?: string | null, days = 14): Promise<GroupInvitation> {
    return unwrap(await supabase.rpc('create_invitation', { p_member_id: memberId, p_email: email ?? null, p_days: days }).single())
  },
  async revoke(id: string): Promise<void> {
    unwrap(await supabase.rpc('revoke_invitation', { p_invitation_id: id }))
  },
  async preview(token: string): Promise<InvitationPreview | null> {
    const rows = unwrapList<InvitationPreview>(await supabase.rpc('get_invitation', { p_token: token }))
    return rows[0] ?? null
  },
  async accept(token: string): Promise<string> {
    return unwrap(await supabase.rpc('accept_invitation', { p_token: token }))
  },
}

export const memberQueries = {
  async listByGroups(groupIds: string[]): Promise<GroupMember[]> {
    if (groupIds.length === 0) return []
    return unwrapList(await supabase.from('group_members').select('*').in('group_id', groupIds))
  },
}
