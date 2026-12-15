import { toNumber, type Contemplation, type ContributionView, type FinancialSummary, type GroupMember, type Payment, type Transaction } from '@/types/database'
import type { ReportTable } from '@/lib/export'
import { contemplationMethodLabel, contemplationStatus, contributionStatus, memberStatus, paymentMethodLabel, paymentStatus, transactionTypeLabel } from './labels'
import { effectiveStatus, sumMoney } from './finance'
import { formatCompetence, formatCurrency, formatDate } from '@/lib/format'

export type ReportKind = 'summary' | 'members' | 'contributions' | 'payments' | 'pending' | 'contemplations' | 'transactions'

export const reportKinds: Array<{ id: ReportKind; label: string; description: string }> = [
  { id: 'summary', label: 'Resumo financeiro', description: 'Totais do grupo calculados a partir dos registros.' },
  { id: 'members', label: 'Lista de participantes', description: 'Participantes, cotas, entrada e situação.' },
  { id: 'contributions', label: 'Histórico de contribuições', description: 'Todas as obrigações do período e sua situação.' },
  { id: 'payments', label: 'Pagamentos confirmados', description: 'Pagamentos confirmados e estornados no período.' },
  { id: 'pending', label: 'Pendências', description: 'Contribuições pendentes e atrasadas.' },
  { id: 'contemplations', label: 'Contemplações', description: 'Contemplações previstas e registradas.' },
  { id: 'transactions', label: 'Movimentações', description: 'Livro de movimentações registradas.' },
]

export interface ReportData {
  members: GroupMember[]
  contributions: ContributionView[]
  payments: Payment[]
  contemplations: Contemplation[]
  transactions: Transaction[]
  summary: FinancialSummary | null
}

export interface ReportPeriod { from?: string; to?: string }

const inPeriod = (date: string | null | undefined, p: ReportPeriod) =>
  Boolean(date) && (!p.from || date! >= p.from) && (!p.to || date! <= p.to)

export function buildReport(kind: ReportKind, d: ReportData, p: ReportPeriod, today: string, includeContacts: boolean): {
  tables: ReportTable[]; summary?: Array<{ label: string; value: string }>
} {
  const memberName = new Map(d.members.map((m) => [m.id, m.display_name]))
  const name = (id: string | null) => (id ? memberName.get(id) ?? '—' : '—')

  switch (kind) {
    case 'summary': {
      const s = d.summary
      const contributions = d.contributions.filter((c) => c.status !== 'cancelled' && inPeriod(c.due_date, p))
      const pays = d.payments.filter((x) => x.status === 'confirmed' && inPeriod(x.paid_on, p))
      const tx = d.transactions.filter((t) => inPeriod(t.occurred_on, p))
      const byType = (type: string) => sumMoney(tx.filter((t) => t.type === type).map((t) => t.amount))
      const reversals = tx.filter((t) => t.type === 'reversal')
      const inTotal = sumMoney(tx.filter((t) => t.direction === 'in').map((t) => t.amount))
      const outTotal = sumMoney(tx.filter((t) => t.direction === 'out').map((t) => t.amount))
      return {
        summary: s ? [
          { label: 'Total esperado (geral)', value: formatCurrency(s.expected_total) },
          { label: 'Recebido e confirmado (geral)', value: formatCurrency(s.confirmed_total) },
          { label: 'Pendente (geral)', value: formatCurrency(s.pending_total) },
          { label: 'Em atraso (geral)', value: formatCurrency(s.overdue_total) },
          { label: 'Despesas (geral)', value: formatCurrency(s.expenses_total) },
          { label: 'Destinado a contemplados', value: formatCurrency(s.payouts_total) },
          { label: 'Saldo calculado (geral)', value: formatCurrency(s.balance) },
          { label: 'Participantes', value: String(s.contributors) },
        ] : undefined,
        tables: [{
          title: 'Movimento no período',
          columns: [{ header: 'Indicador' }, { header: 'Valor', align: 'right' }],
          rows: [
            ['Contribuições previstas (vencimento no período)', formatCurrency(sumMoney(contributions.map((c) => c.expected_amount)))],
            ['Pagamentos confirmados no período', formatCurrency(sumMoney(pays.map((x) => x.amount)))],
            ['Despesas registradas', formatCurrency(byType('expense'))],
            ['Valores destinados a contemplados', formatCurrency(byType('payout'))],
            ['Ajustes de entrada', formatCurrency(byType('adjustment_in'))],
            ['Ajustes de saída', formatCurrency(byType('adjustment_out'))],
            ['Estornos (entradas − saídas)', formatCurrency(sumMoney(reversals.map((t) => (t.direction === 'in' ? 1 : -1) * toNumber(t.amount))))],
            ['Total de entradas registradas', formatCurrency(inTotal)],
            ['Total de saídas registradas', formatCurrency(outTotal)],
          ],
          totals: ['Resultado do período (entradas − saídas)', formatCurrency(sumMoney([inTotal, -outTotal]))],
        }],
      }
    }
    case 'members': {
      const rows = [...d.members].filter((m) => m.is_contributor || m.role === 'admin')
      return { tables: [{
        title: 'Participantes',
        columns: [{ header: 'Cota' }, { header: 'Nome' }, ...(includeContacts ? [{ header: 'E-mail' }, { header: 'Telefone' }] : []),
          { header: 'Entrada' }, { header: 'Saída' }, { header: 'Situação' }],
        rows: rows.map((m) => [String(m.quota_number ?? '—'), m.display_name,
          ...(includeContacts ? [m.email ?? '—', m.phone ?? '—'] : []),
          formatDate(m.joined_at), formatDate(m.left_at), memberStatus[m.status].label]),
        totals: [`${rows.length} registro(s)`, '', ...(includeContacts ? ['', ''] : []), '', '', ''],
      }] }
    }
    case 'contributions':
    case 'pending': {
      let rows = d.contributions.filter((c) => inPeriod(c.due_date, p))
      if (kind === 'pending') rows = rows.filter((c) => ['pending', 'overdue'].includes(effectiveStatus(c.status, c.due_date, today)))
      const open = (c: ContributionView) => Math.max(0, toNumber(c.expected_amount) - toNumber(c.paid_amount))
      return { tables: [{
        title: kind === 'pending' ? 'Pendências' : 'Histórico de contribuições',
        columns: [{ header: 'Participante' }, { header: 'Competência' }, { header: 'Vencimento' }, { header: 'Previsto', align: 'right' },
          { header: kind === 'pending' ? 'Em aberto' : 'Pago', align: 'right' }, { header: 'Situação' }],
        rows: rows.map((c) => [c.member_name, formatCompetence(c.competence), formatDate(c.due_date), formatCurrency(c.expected_amount),
          formatCurrency(kind === 'pending' ? open(c) : c.paid_amount), contributionStatus[effectiveStatus(c.status, c.due_date, today)].label]),
        totals: ['Total', '', '', formatCurrency(sumMoney(rows.filter((c) => c.status !== 'cancelled').map((c) => c.expected_amount))),
          formatCurrency(kind === 'pending' ? sumMoney(rows.map(open)) : sumMoney(rows.map((c) => c.paid_amount))), `${rows.length} registro(s)`],
      }] }
    }
    case 'payments': {
      const rows = d.payments.filter((x) => inPeriod(x.paid_on, p))
      return { tables: [{
        title: 'Pagamentos',
        columns: [{ header: 'Data' }, { header: 'Participante' }, { header: 'Forma' }, { header: 'Valor', align: 'right' }, { header: 'Situação' }, { header: 'Observação' }],
        rows: rows.map((x) => [formatDate(x.paid_on), name(x.member_id), paymentMethodLabel[x.method], formatCurrency(x.amount),
          paymentStatus[x.status].label, x.status === 'reversed' ? `Estorno: ${x.reversal_reason ?? ''}` : x.notes ?? '']),
        totals: ['Total confirmado', '', '', formatCurrency(sumMoney(rows.filter((x) => x.status === 'confirmed').map((x) => x.amount))), '', ''],
      }] }
    }
    case 'contemplations': {
      const rows = d.contemplations.filter((c) => !p.from && !p.to ? true : inPeriod(c.contemplated_on ?? c.scheduled_date, p))
      return { tables: [{
        title: 'Contemplações',
        columns: [{ header: 'Participante' }, { header: 'Prevista' }, { header: 'Contemplação' }, { header: 'Valor previsto', align: 'right' }, { header: 'Método' }, { header: 'Situação' }],
        rows: rows.map((c) => [name(c.member_id), formatDate(c.scheduled_date), formatDate(c.contemplated_on), formatCurrency(c.expected_amount),
          contemplationMethodLabel[c.method], contemplationStatus[c.status].label]),
      }] }
    }
    case 'transactions': {
      const rows = d.transactions.filter((t) => inPeriod(t.occurred_on, p))
      return { tables: [{
        title: 'Movimentações registradas',
        columns: [{ header: 'Data' }, { header: 'Tipo' }, { header: 'Descrição' }, { header: 'Participante' }, { header: 'Entrada', align: 'right' }, { header: 'Saída', align: 'right' }],
        rows: rows.map((t) => [formatDate(t.occurred_on), transactionTypeLabel[t.type], t.description, name(t.member_id),
          t.direction === 'in' ? formatCurrency(t.amount) : '', t.direction === 'out' ? formatCurrency(t.amount) : '']),
        totals: ['Totais', '', '', '', formatCurrency(sumMoney(rows.filter((t) => t.direction === 'in').map((t) => t.amount))),
          formatCurrency(sumMoney(rows.filter((t) => t.direction === 'out').map((t) => t.amount)))],
      }] }
    }
  }
}
