import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, CalendarClock, CheckCircle2, Clock, FolderKanban, Plus, Receipt, Users, Wallet,
} from 'lucide-react'
import { PageHeader } from '@/components/ui/Misc'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Badge } from '@/components/ui/Badge'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/States'
import { CHART_COLORS, ContributionsTrendChart, DonutChart, MonthlyBarChart } from '@/components/charts/Charts'
import { useAuth } from '@/contexts/AuthContext'
import { useMyGroups } from '@/hooks/useMyGroups'
import { useAsync } from '@/hooks/useAsync'
import { contributionService, paymentService } from '@/services/contributions'
import { memberQueries } from '@/services/members'
import { auditService } from '@/services/audit'
import { contributionTotals, effectiveStatus, monthlySeries, paymentDistribution } from '@/domain/finance'
import { auditActionLabel, contributionStatus, entityTypeLabel, paymentMethodLabel } from '@/domain/labels'
import { addDays, formatCurrency, formatDate, formatDateTime, formatPercent, todaySP } from '@/lib/format'
import { ParticipantSummary } from '@/pages/participant/ParticipantSummary'

export function DashboardPage() {
  const { profile } = useAuth()
  const groups = useMyGroups()
  const firstName = profile?.full_name?.split(' ')[0]

  if (groups.loading) return <LoadingState />
  if (groups.error) return <ErrorState message={groups.error} onRetry={groups.reload} />

  return (
    <>
      <PageHeader
        title={firstName ? `Olá, ${firstName}` : 'Início'}
        description="Acompanhe seus grupos e as próximas obrigações."
        actions={<Link to="/app/grupos/novo"><Button icon={<Plus className="size-4" />}>Novo grupo</Button></Link>}
      />
      {groups.adminActive.length > 0 ? (
        <AdminDashboard groupIds={groups.adminActive.map((g) => g.id)} groupNames={Object.fromEntries(groups.admin.map((g) => [g.id, g.name]))} />
      ) : groups.participant.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban className="size-6" />}
            title="Você ainda não tem grupos"
            description="Crie seu primeiro grupo para começar a organizar as contribuições, ou abra o link de convite que recebeu de um administrador."
            action={<Link to="/app/grupos/novo"><Button icon={<Plus className="size-4" />}>Criar meu primeiro grupo</Button></Link>}
          />
        </Card>
      ) : null}
      {groups.participant.length > 0 && (
        <div className={groups.adminActive.length > 0 ? 'mt-10' : ''}>
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Minha participação</h2>
          <ParticipantSummary groups={groups.participant} compact />
        </div>
      )}
    </>
  )
}

function AdminDashboard({ groupIds, groupNames }: { groupIds: string[]; groupNames: Record<string, string> }) {
  const today = todaySP()
  const data = useAsync(async () => {
    const [contributions, payments, members, activity] = await Promise.all([
      contributionService.list({ groupIds }),
      paymentService.list({ groupIds }),
      memberQueries.listByGroups(groupIds),
      auditService.list({ limit: 40 }),
    ])
    return { contributions, payments, members, activity: activity.filter((a) => a.group_id && groupIds.includes(a.group_id)).slice(0, 8) }
  }, [groupIds.join(',')])

  const view = useMemo(() => {
    if (!data.data) return null
    const { contributions, payments, members } = data.data
    const totals = contributionTotals(contributions, today)
    const fromMonth = addDays(today, -365).slice(0, 7)
    const toMonth = addDays(today, 95).slice(0, 7)
    const series = monthlySeries(contributions, payments, fromMonth, toMonth)
    const history = series.filter((p) => p.month <= today.slice(0, 7))
    const distribution = paymentDistribution(payments)
    const participants = members.filter((m) => m.is_contributor && (m.status === 'active' || m.status === 'suspended')).length
    const upcoming = contributions
      .filter((c) => c.status !== 'paid' && c.status !== 'cancelled' && c.due_date >= today && c.due_date <= addDays(today, 30))
      .slice(0, 8)
    return { totals, series, history, distribution, participants, upcoming }
  }, [data.data, today])

  if (data.loading && !data.data) return <LoadingState />
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />
  if (!view) return null
  const { totals } = view

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Grupos ativos" value={groupIds.length} icon={<FolderKanban className="size-5" />} />
        <StatCard label="Total de participantes" value={view.participants} icon={<Users className="size-5" />} tone="info" />
        <StatCard label="Contribuições esperadas" value={formatCurrency(totals.expected)} hint={`${totals.total} obrigações geradas`} icon={<Wallet className="size-5" />} />
        <StatCard label="Contribuições registradas" value={formatCurrency(totals.confirmed)} hint="Pagamentos confirmados" icon={<CheckCircle2 className="size-5" />} tone="success" />
        <StatCard label="Pagamentos pendentes" value={formatCurrency(totals.pending)} hint={`${totals.pendingCount} a vencer`} icon={<Clock className="size-5" />} tone="warning" />
        <StatCard label="Pagamentos atrasados" value={formatCurrency(totals.overdue)} hint={`${totals.overdueCount} em atraso`} icon={<AlertTriangle className="size-5" />} tone="danger" />
      </div>

      {totals.total === 0 && (
        <Card><EmptyState title="Nenhuma contribuição gerada ainda" description="Abra um grupo e use “Gerar contribuições” para criar o calendário de obrigações a partir das configurações do grupo." /></Card>
      )}

      {totals.total > 0 && (
        <>
          <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
            <Card>
              <CardHeader title="Evolução das contribuições" description="Previsto por vencimento x confirmado por data de pagamento" />
              <CardBody><ContributionsTrendChart data={view.series} /></CardBody>
            </Card>
            <Card>
              <CardHeader title="Adimplência" description="Contribuições já vencidas" />
              <CardBody>
                <DonutChart
                  centerValue={formatPercent(totals.complianceRate)}
                  centerLabel="em dia"
                  data={[
                    { name: 'Pagas', value: totals.paidCount, color: CHART_COLORS.positive },
                    { name: 'Atrasadas', value: totals.overdueCount, color: CHART_COLORS.negative },
                    { name: 'A vencer', value: totals.pendingCount, color: CHART_COLORS.pending },
                  ]}
                />
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
            <Card>
              <CardHeader title="Histórico mensal de arrecadação registrada" description="Pagamentos confirmados por mês" />
              <CardBody><MonthlyBarChart data={view.history} /></CardBody>
            </Card>
            <Card>
              <CardHeader title="Distribuição dos pagamentos" description="Por forma de pagamento" />
              <CardBody>
                {view.distribution.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">Nenhum pagamento confirmado ainda.</p>
                ) : (
                  <DonutChart
                    valueFormatter={formatCurrency}
                    data={view.distribution.map((d, i) => ({
                      name: paymentMethodLabel[d.method as keyof typeof paymentMethodLabel] ?? d.method,
                      value: d.total, color: CHART_COLORS.series[i % CHART_COLORS.series.length],
                    }))}
                  />
                )}
              </CardBody>
            </Card>
          </div>
        </>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Próximos vencimentos" description="Próximos 30 dias" />
          <CardBody className="pt-3">
            {view.upcoming.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhum vencimento nos próximos 30 dias.</p>
            ) : (
              <ul className="divide-y divide-line">
                {view.upcoming.map((c) => {
                  const st = contributionStatus[effectiveStatus(c.status, c.due_date, today)]
                  return (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <CalendarClock className="size-4 shrink-0 text-slate-400" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">{c.member_name}</p>
                          <p className="truncate text-xs text-slate-500">{groupNames[c.group_id]} · vence {formatDate(c.due_date)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular text-sm font-medium">{formatCurrency(c.expected_amount)}</span>
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Atividades recentes" description="Registros da auditoria" />
          <CardBody className="pt-3">
            {data.data!.activity.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhuma atividade registrada.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.data!.activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 py-3">
                    <Receipt className="mt-0.5 size-4 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">{auditActionLabel(a.action)}</p>
                      <p className="truncate text-xs text-slate-500">
                        {entityTypeLabel[a.entity_type] ?? a.entity_type} · {a.group_id ? groupNames[a.group_id] : ''} · {formatDateTime(a.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
