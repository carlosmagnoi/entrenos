import { Archive, ArchiveRestore, CalendarPlus } from 'lucide-react'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { DescriptionList } from '@/components/ui/Misc'
import { ErrorState, LoadingState } from '@/components/feedback/States'
import { useConfirm } from '@/components/feedback/ConfirmDialog'
import { useToast } from '@/components/feedback/Toast'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { groupService } from '@/services/groups'
import { contributionService } from '@/services/contributions'
import { contemplationMethodLabel, periodicityLabel } from '@/domain/labels'
import { usesDueDay } from '@/domain/schedule'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format'
import { useGroup } from '../GroupContext'
import { FinancialSummaryCards } from './FinancialSummaryCards'

export function OverviewTab() {
  const { group: g, directory, readOnly, reloadGroup, isOwner } = useGroup()
  const summary = useAsync(() => groupService.financialSummary(g.id), [g.id, g.updated_at])
  const schedules = useAsync(() => contributionService.schedules(g.id), [g.id])
  const confirm = useConfirm()
  const { run, pending } = useAction()
  const toast = useToast()

  const contributors = directory.filter((d) => d.is_contributor && (d.status === 'active' || d.status === 'suspended')).length

  const generate = async () => {
    const { confirmed } = await confirm({
      title: 'Gerar contribuições',
      message: <>Serão criados os {g.duration_periods} períodos do calendário e as obrigações de cada participante ativo (a partir da data de entrada de cada um). Registros já existentes não são duplicados.</>,
      confirmLabel: 'Gerar',
    })
    if (!confirmed) return
    const r = await run(() => groupService.generateContributions(g.id))
    if (r) {
      await Promise.all([summary.reload(), schedules.reload(), reloadGroup()])
      toast.success(`${r.contributions_created} contribuição(ões) e ${r.schedules_created} período(s) criados.`)
    }
  }

  const toggleArchive = async () => {
    const archiving = g.status === 'active'
    const { confirmed } = await confirm({
      title: archiving ? 'Arquivar grupo' : 'Reativar grupo',
      message: archiving
        ? 'O grupo ficará somente para consulta: nenhum lançamento poderá ser feito até a reativação. Nada será apagado.'
        : 'O grupo voltará a aceitar lançamentos. A reativação conta no limite de grupos do seu plano.',
      confirmLabel: archiving ? 'Arquivar' : 'Reativar',
      danger: archiving,
    })
    if (!confirmed) return
    const r = await run(() => groupService.setArchived(g.id, archiving), archiving ? 'Grupo arquivado.' : 'Grupo reativado.')
    if (r) await reloadGroup()
  }

  return (
    <div className="space-y-6">
      {summary.loading ? <LoadingState /> : summary.error ? <ErrorState message={summary.error} onRetry={summary.reload} /> : summary.data && (
        <FinancialSummaryCards summary={summary.data} />
      )}
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title="Informações do grupo" />
          <CardBody>
            <DescriptionList items={[
              { label: 'Descrição', value: g.description || '—' },
              { label: 'Valor da contribuição', value: formatCurrency(g.contribution_amount) },
              { label: 'Periodicidade', value: periodicityLabel[g.periodicity] },
              { label: usesDueDay(g.periodicity) ? 'Início / vencimento' : 'Primeiro vencimento', value: usesDueDay(g.periodicity) ? `${formatDate(g.start_date)} · dia ${g.due_day}` : formatDate(g.start_date) },
              { label: 'Duração prevista', value: `${g.duration_periods} períodos` },
              { label: 'Participantes', value: `${contributors} de ${g.max_participants}` },
              { label: 'Modalidade de contemplação', value: contemplationMethodLabel[g.contemplation_method] },
              { label: 'Detalhes da modalidade', value: g.contemplation_notes || '—' },
              { label: 'Transparência', value: [g.show_financial_summary && 'Resumo financeiro', g.show_payment_board && 'Quadro de pagamentos'].filter(Boolean).join(', ') || 'Somente dados individuais' },
              { label: 'Criado em', value: formatDateTime(g.created_at) },
            ]} />
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Calendário de contribuições" description={schedules.data?.length ? `${schedules.data.length} períodos gerados` : 'Ainda não gerado'} />
            <CardBody className="space-y-4">
              <p className="text-sm text-slate-600">
                Gere as obrigações de contribuição de acordo com o calendário configurado. Rode novamente após cadastrar novos participantes.
              </p>
              <Button fullWidth icon={<CalendarPlus className="size-4" />} onClick={generate} loading={pending} disabled={readOnly || contributors === 0}>
                Gerar contribuições
              </Button>
              {contributors === 0 && <p className="text-xs text-slate-500">Cadastre ao menos um participante antes de gerar.</p>}
              {schedules.data && schedules.data.length > 0 && (
                <ul className="max-h-56 divide-y divide-line overflow-y-auto text-sm">
                  {schedules.data.map((s) => (
                    <li key={s.id} className="flex justify-between py-2"><span className="text-slate-500">{s.period_number}º período</span><span className="tabular">{formatDate(s.due_date)}</span></li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          {isOwner && (
            <Card>
              <CardHeader title={g.status === 'active' ? 'Arquivar grupo' : 'Reativar grupo'} />
              <CardBody>
                <p className="mb-4 text-sm text-slate-600">{g.status === 'active' ? 'Grupos encerrados podem ser arquivados. O histórico é preservado.' : 'Reative para voltar a registrar informações.'}</p>
                <Button variant={g.status === 'active' ? 'outline' : 'secondary'} fullWidth onClick={toggleArchive} loading={pending}
                  icon={g.status === 'active' ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}>
                  {g.status === 'active' ? 'Arquivar grupo' : 'Reativar grupo'}
                </Button>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
