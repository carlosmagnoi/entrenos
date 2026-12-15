import { useMemo, useState } from 'react'
import { Wallet } from 'lucide-react'
import { PageHeader } from '@/components/ui/Misc'
import { Card, CardHeader } from '@/components/ui/Card'
import { Select } from '@/components/ui/Field'
import { DataTable } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { StatCard } from '@/components/ui/StatCard'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/States'
import { useMyGroups } from '@/hooks/useMyGroups'
import { useAsync } from '@/hooks/useAsync'
import { paymentService } from '@/services/contributions'
import { contributionTotals, effectiveStatus } from '@/domain/finance'
import { contributionStatus, paymentMethodLabel, paymentStatus } from '@/domain/labels'
import { formatCompetence, formatCurrency, formatDate, todaySP } from '@/lib/format'
import { ParticipantSummary, useMyContributions } from './ParticipantSummary'

export function ParticipationPage() {
  const groups = useMyGroups()
  const [groupFilter, setGroupFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const today = todaySP()
  const contributions = useMyContributions(groups.participant)
  const memberIds = groups.participant.map((g) => g.my_member.id)
  const payments = useAsync(async () => {
    const all = await Promise.all(memberIds.map((id) => paymentService.list({ memberId: id })))
    return all.flat().sort((a, b) => b.paid_on.localeCompare(a.paid_on))
  }, [memberIds.join(',')])

  const names = Object.fromEntries(groups.participant.map((g) => [g.id, g.name]))
  const rows = useMemo(() => (contributions.data ?? []).filter((c) =>
    (!groupFilter || c.group_id === groupFilter) &&
    (!statusFilter || effectiveStatus(c.status, c.due_date, today) === statusFilter)), [contributions.data, groupFilter, statusFilter, today])
  const totals = contributionTotals(contributions.data ?? [], today)

  if (groups.loading) return <LoadingState />
  if (groups.error) return <ErrorState message={groups.error} onRetry={groups.reload} />

  return (
    <>
      <PageHeader title="Minha participação" description="Suas contribuições, pagamentos e próximos vencimentos em todos os grupos." />
      {groups.participant.length === 0 ? (
        <Card>
          <EmptyState icon={<Wallet className="size-6" />} title="Você ainda não participa de grupos"
            description="Quando um administrador enviar um link de convite, abra-o com esta conta para acompanhar suas contribuições aqui." />
        </Card>
      ) : (
        <div className="space-y-8">
          <ParticipantSummary groups={groups.participant} />
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Total pago (confirmado)" value={formatCurrency(totals.confirmed)} tone="success" />
            <StatCard label="A vencer" value={formatCurrency(totals.pending)} tone="warning" />
            <StatCard label="Em atraso" value={formatCurrency(totals.overdue)} tone="danger" />
          </div>
          <Card>
            <CardHeader title="Minhas contribuições" />
            <div className="grid gap-3 p-5 sm:grid-cols-2 lg:max-w-xl">
              <Select label="Grupo" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
                <option value="">Todos os grupos</option>
                {groups.participant.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </Select>
              <Select label="Situação" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">Todas</option>
                {Object.entries(contributionStatus).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </Select>
            </div>
            {contributions.loading ? <LoadingState /> : (
              <DataTable
                rows={rows}
                rowKey={(r) => r.id}
                empty={<EmptyState title="Nenhuma contribuição encontrada" description="Ajuste os filtros ou aguarde o administrador gerar o calendário." />}
                columns={[
                  { key: 'comp', header: 'Competência', cell: (r) => formatCompetence(r.competence) },
                  { key: 'group', header: 'Grupo', cell: (r) => names[r.group_id], hideOnMobile: true },
                  { key: 'due', header: 'Vencimento', cell: (r) => formatDate(r.due_date) },
                  { key: 'value', header: 'Valor', align: 'right', cell: (r) => formatCurrency(r.expected_amount) },
                  { key: 'paid', header: 'Pago em', cell: (r) => formatDate(r.paid_at), hideOnMobile: true },
                  { key: 'st', header: 'Situação', cell: (r) => { const s = contributionStatus[effectiveStatus(r.status, r.due_date, today)]; return <Badge tone={s.tone}>{s.label}</Badge> } },
                ]}
              />
            )}
          </Card>
          <Card>
            <CardHeader title="Histórico de pagamentos" description="Pagamentos confirmados pelo administrador" />
            {payments.loading ? <LoadingState /> : payments.error ? <ErrorState message={payments.error} onRetry={payments.reload} /> : (
              <DataTable
                rows={payments.data ?? []}
                rowKey={(r) => r.id}
                empty={<EmptyState title="Nenhum pagamento registrado ainda" />}
                columns={[
                  { key: 'date', header: 'Data', cell: (r) => formatDate(r.paid_on) },
                  { key: 'group', header: 'Grupo', cell: (r) => names[r.group_id], hideOnMobile: true },
                  { key: 'method', header: 'Forma', cell: (r) => paymentMethodLabel[r.method], hideOnMobile: true },
                  { key: 'amount', header: 'Valor', align: 'right', cell: (r) => formatCurrency(r.amount) },
                  { key: 'st', header: 'Situação', cell: (r) => <Badge tone={paymentStatus[r.status].tone}>{paymentStatus[r.status].label}</Badge> },
                ]}
              />
            )}
          </Card>
        </div>
      )}
    </>
  )
}
