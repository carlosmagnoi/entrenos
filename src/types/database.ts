/** Tipos das tabelas do banco (espelham supabase/migrations). */

export type PlatformRole = 'user' | 'superadmin'
export type AccountStatus = 'active' | 'suspended'
export type GroupStatus = 'active' | 'archived'
export type MemberRole = 'admin' | 'participant'
export type MemberStatus = 'active' | 'suspended' | 'left' | 'removed'
export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired'
export type Periodicity = 'weekly' | 'biweekly' | 'monthly' | 'bimonthly' | 'quarterly'
export type ContributionStatus = 'pending' | 'paid' | 'overdue' | 'cancelled'
export type PaymentStatus = 'confirmed' | 'reversed'
export type PaymentMethod = 'pix' | 'cash' | 'transfer' | 'boleto' | 'card' | 'other'
export type ContemplationMethod = 'draw_external' | 'bid' | 'predefined_order' | 'agreement' | 'other'
export type ContemplationStatus = 'scheduled' | 'contemplated' | 'paid_out' | 'cancelled'
export type TransactionType = 'contribution' | 'expense' | 'payout' | 'adjustment_in' | 'adjustment_out' | 'reversal'
export type TransactionDirection = 'in' | 'out'
export type DocumentKind = 'receipt' | 'rules' | 'report' | 'other'
export type DocumentVisibility = 'admins' | 'members'
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'cancelled'

/** NUMERIC chega do PostgREST como number ou string; normalizamos com toNumber. */
export type Money = number | string

export interface Plan {
  code: string
  name: string
  description: string | null
  max_groups: number | null
  max_participants: number | null
  price_monthly: Money
  features: string[]
  is_custom: boolean
  is_active: boolean
  sort_order: number
}

export interface Profile {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  avatar_url: string | null
  platform_role: PlatformRole
  account_status: AccountStatus
  suspended_reason: string | null
  suspended_at: string | null
  created_at: string
}

export interface Subscription {
  id: string
  user_id: string
  plan_code: string
  status: SubscriptionStatus
  custom_max_groups: number | null
  custom_max_participants: number | null
  current_period_start: string | null
  current_period_end: string | null
  notes: string | null
  created_at: string
}

export interface AccountLimits {
  plan_code: string
  plan_name: string
  max_groups: number | null
  max_participants: number | null
  used_groups: number
  used_participants: number
}

export interface Group {
  id: string
  owner_id: string
  name: string
  description: string | null
  status: GroupStatus
  max_participants: number
  contribution_amount: Money
  periodicity: Periodicity
  due_day: number
  start_date: string
  duration_periods: number
  contemplation_method: ContemplationMethod
  contemplation_notes: string | null
  show_financial_summary: boolean
  show_payment_board: boolean
  archived_at: string | null
  created_at: string
  updated_at: string
}

export interface GroupMember {
  id: string
  group_id: string
  user_id: string | null
  role: MemberRole
  status: MemberStatus
  is_contributor: boolean
  display_name: string
  email: string | null
  phone: string | null
  quota_number: number | null
  joined_at: string
  left_at: string | null
  notes: string | null
  created_at: string
}

export interface DirectoryEntry {
  member_id: string
  display_name: string
  role: MemberRole
  status: MemberStatus
  quota_number: number | null
  is_contributor: boolean
  is_me: boolean
  joined_at: string
}

export interface GroupInvitation {
  id: string
  group_id: string
  member_id: string
  token: string
  email: string | null
  status: InvitationStatus
  invited_by: string | null
  expires_at: string
  accepted_at: string | null
  created_at: string
}

export interface InvitationPreview {
  invitation_id: string
  group_id: string
  group_name: string
  group_description: string | null
  member_name: string
  inviter_name: string | null
  status: InvitationStatus
  expires_at: string
  contribution_amount: Money
  periodicity: Periodicity
}

export interface GroupRule {
  id: string
  group_id: string
  version: number
  title: string
  content: string
  change_note: string | null
  created_by: string | null
  created_at: string
}

export interface ContributionSchedule {
  id: string
  group_id: string
  period_number: number
  competence: string
  due_date: string
}

export interface Contribution {
  id: string
  group_id: string
  schedule_id: string
  member_id: string
  competence: string
  expected_amount: Money
  due_date: string
  paid_at: string | null
  status: ContributionStatus
  notes: string | null
  cancelled_reason: string | null
  cancelled_at: string | null
  created_at: string
}

export type EffectiveStatus = 'pending' | 'paid' | 'overdue' | 'cancelled'

export interface ContributionView extends Contribution {
  effective_status: EffectiveStatus
  paid_amount: Money
  member_name: string
  period_number: number
}

export interface Payment {
  id: string
  contribution_id: string
  group_id: string
  member_id: string
  amount: Money
  paid_on: string
  method: PaymentMethod
  receipt_document_id: string | null
  status: PaymentStatus
  notes: string | null
  confirmed_by: string | null
  confirmed_at: string
  reversed_by: string | null
  reversed_at: string | null
  reversal_reason: string | null
}

export interface Contemplation {
  id: string
  group_id: string
  member_id: string
  period_number: number | null
  scheduled_date: string | null
  contemplated_on: string | null
  expected_amount: Money
  status: ContemplationStatus
  method: ContemplationMethod
  notes: string | null
  cancelled_reason: string | null
  registered_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

export interface Transaction {
  id: string
  group_id: string
  member_id: string | null
  contribution_id: string | null
  payment_id: string | null
  contemplation_id: string | null
  reverses_id: string | null
  type: TransactionType
  direction: TransactionDirection
  amount: Money
  occurred_on: string
  description: string
  created_by: string | null
  created_at: string
}

export interface FinancialSummary {
  expected_total: Money
  confirmed_total: Money
  pending_total: Money
  overdue_total: Money
  expenses_total: Money
  payouts_total: Money
  adjustments_net: Money
  reversals_net: Money
  balance: Money
  contributors: number
  contributions_count: number
  paid_count: number
  pending_count: number
  overdue_count: number
}

export interface AppNotification {
  id: string
  user_id: string
  group_id: string | null
  type: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

export interface DocumentRecord {
  id: string
  group_id: string
  uploaded_by: string | null
  member_id: string | null
  contribution_id: string | null
  kind: DocumentKind
  visibility: DocumentVisibility
  title: string
  storage_path: string
  mime_type: string | null
  size_bytes: number | null
  created_at: string
}

export interface AuditLog {
  id: number
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  group_id: string | null
  reason: string | null
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  created_at: string
}

export interface PaymentBoardEntry {
  member_id: string
  display_name: string
  period_number: number
  competence: string
  effective_status: EffectiveStatus
}

export interface PlatformStats {
  users_total: number
  users_suspended: number
  groups_active: number
  groups_archived: number
  members_total: number
  contributions_total: number
  payments_confirmed: number
  new_users_30d: number
  subscriptions_by_plan: Record<string, number>
}

export interface AdminGroupRow {
  id: string
  name: string
  status: GroupStatus
  owner_id: string
  owner_name: string
  owner_email: string | null
  participants: number
  contribution_amount: Money
  periodicity: Periodicity
  created_at: string
}

export function toNumber(v: Money | null | undefined): number {
  if (v === null || v === undefined) return 0
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}
