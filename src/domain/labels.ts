import type {
  ContemplationMethod, ContemplationStatus, DocumentKind, EffectiveStatus, InvitationStatus,
  MemberRole, MemberStatus, PaymentMethod, PaymentStatus, Periodicity, SubscriptionStatus, TransactionType,
} from '@/types/database'

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'

export const periodicityLabel: Record<Periodicity, string> = {
  weekly: 'Semanal', biweekly: 'Quinzenal', monthly: 'Mensal', bimonthly: 'Bimestral', quarterly: 'Trimestral',
}

export const contributionStatus: Record<EffectiveStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pendente', tone: 'warning' },
  paid: { label: 'Pago', tone: 'success' },
  overdue: { label: 'Atrasado', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
}

export const paymentStatus: Record<PaymentStatus, { label: string; tone: Tone }> = {
  confirmed: { label: 'Confirmado', tone: 'success' },
  reversed: { label: 'Estornado', tone: 'danger' },
}

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  pix: 'Pix', cash: 'Dinheiro', transfer: 'Transferência', boleto: 'Boleto', card: 'Cartão', other: 'Outro',
}

export const contemplationMethodLabel: Record<ContemplationMethod, string> = {
  draw_external: 'Sorteio realizado fora da plataforma',
  bid: 'Lance',
  predefined_order: 'Ordem pré-definida',
  agreement: 'Acordo entre participantes',
  other: 'Outro',
}

export const contemplationStatus: Record<ContemplationStatus, { label: string; tone: Tone }> = {
  scheduled: { label: 'Prevista', tone: 'info' },
  contemplated: { label: 'Contemplado', tone: 'brand' },
  paid_out: { label: 'Valor entregue', tone: 'success' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
}

export const memberStatus: Record<MemberStatus, { label: string; tone: Tone }> = {
  active: { label: 'Ativo', tone: 'success' },
  suspended: { label: 'Suspenso', tone: 'warning' },
  left: { label: 'Saiu', tone: 'neutral' },
  removed: { label: 'Removido', tone: 'danger' },
}

export const memberRoleLabel: Record<MemberRole, string> = { admin: 'Administrador', participant: 'Participante' }

export const invitationStatus: Record<InvitationStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Aguardando', tone: 'warning' },
  accepted: { label: 'Aceito', tone: 'success' },
  revoked: { label: 'Revogado', tone: 'neutral' },
  expired: { label: 'Expirado', tone: 'danger' },
}

export const transactionTypeLabel: Record<TransactionType, string> = {
  contribution: 'Contribuição recebida',
  expense: 'Despesa',
  payout: 'Valor destinado a contemplado',
  adjustment_in: 'Ajuste (entrada)',
  adjustment_out: 'Ajuste (saída)',
  reversal: 'Estorno',
}

export const documentKindLabel: Record<DocumentKind, string> = {
  receipt: 'Comprovante', rules: 'Regras', report: 'Relatório', other: 'Outro',
}

export const subscriptionStatusLabel: Record<SubscriptionStatus, string> = {
  active: 'Ativa', trialing: 'Em teste', past_due: 'Pagamento pendente', cancelled: 'Cancelada',
}

const auditActionLabels: Record<string, string> = {
  'payment.confirm': 'Pagamento confirmado',
  'payment.reverse': 'Pagamento estornado',
  'contribution.cancel': 'Contribuição cancelada',
  'contribution.amount_change': 'Valor de contribuição alterado',
  'contribution.notes': 'Observação de contribuição',
  'contribution.mark_overdue': 'Contribuições marcadas como atrasadas',
  'contributions.generate': 'Contribuições geradas',
  'invitation.create': 'Convite criado',
  'invitation.revoke': 'Convite revogado',
  'invitation.accept': 'Convite aceito',
  'rules.create': 'Regras publicadas',
  'rules.update': 'Regras alteradas',
  'transaction.expense': 'Despesa registrada',
  'transaction.payout': 'Valor destinado registrado',
  'transaction.adjustment_in': 'Ajuste de entrada',
  'transaction.adjustment_out': 'Ajuste de saída',
  'transaction.reverse': 'Movimentação estornada',
  'member.role_admin': 'Promovido a administrador',
  'member.role_participant': 'Alterado para participante',
  'member.status_active': 'Participante reativado',
  'member.status_suspended': 'Participante suspenso',
  'member.status_left': 'Saída de participante',
  'member.status_removed': 'Participante removido',
  'groups.insert': 'Grupo criado',
  'groups.update': 'Grupo alterado',
  'group_members.insert': 'Participante cadastrado',
  'group_members.update': 'Participante alterado',
  'contemplations.insert': 'Contemplação registrada',
  'contemplations.update': 'Contemplação alterada',
  'documents.insert': 'Documento enviado',
  'account.suspended': 'Conta suspensa',
  'account.active': 'Conta reativada',
  'subscription.update': 'Assinatura alterada',
  'plans.update': 'Plano alterado',
  'plans.insert': 'Plano criado',
}

export function auditActionLabel(action: string): string {
  return auditActionLabels[action] ?? action
}

export const entityTypeLabel: Record<string, string> = {
  groups: 'Grupo', group_members: 'Participante', group_invitations: 'Convite', group_rules: 'Regras',
  contribution_schedules: 'Calendário', contributions: 'Contribuição', payments: 'Pagamento',
  contemplations: 'Contemplação', transactions: 'Movimentação', documents: 'Documento',
  subscriptions: 'Assinatura', plans: 'Plano', profiles: 'Conta',
}
