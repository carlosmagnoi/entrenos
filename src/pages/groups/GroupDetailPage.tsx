import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, BookOpen, CalendarCheck, FileBarChart, History, LayoutDashboard, Pencil, Sparkles, Users, Wallet,
} from 'lucide-react'
import { PageHeader, Tabs } from '@/components/ui/Misc'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useAuth } from '@/contexts/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { useQueryParam } from '@/hooks/useQueryParam'
import { getMyMembership, groupService } from '@/services/groups'
import { periodicityLabel } from '@/domain/labels'
import { formatCurrency } from '@/lib/format'
import { GroupContext, type GroupCtx } from './GroupContext'
import { OverviewTab } from './tabs/OverviewTab'
import { MembersTab } from './tabs/MembersTab'
import { ContributionsTab } from './tabs/ContributionsTab'
import { ContemplationsTab } from './tabs/ContemplationsTab'
import { FinanceTab } from './tabs/FinanceTab'
import { RulesDocsTab } from './tabs/RulesDocsTab'
import { AuditTab } from './tabs/AuditTab'
import { ParticipantOverviewTab, PaymentBoardTab } from './tabs/ParticipantTabs'

export function GroupDetailPage() {
  const { id = '' } = useParams()
  const { user, isSuspended } = useAuth()
  const group = useAsync(() => groupService.get(id), [id])
  const me = useAsync(() => (user ? getMyMembership(id, user.id) : Promise.resolve(null)), [id, user?.id])
  const directory = useAsync(() => groupService.directory(id), [id])
  const [tab, setTab] = useQueryParam('aba', 'visao-geral')

  const ctx = useMemo<GroupCtx | null>(() => {
    if (!group.data) return null
    const isOwner = group.data.owner_id === user?.id
    const isAdmin = isOwner || (me.data?.role === 'admin' && me.data.status === 'active')
    const names = new Map((directory.data ?? []).map((d) => [d.member_id, d.display_name]))
    return {
      group: group.data,
      me: me.data ?? null,
      isAdmin,
      isOwner,
      directory: directory.data ?? [],
      memberName: (mid) => (mid ? names.get(mid) ?? 'Participante' : '—'),
      reloadGroup: group.reload,
      reloadDirectory: directory.reload,
      readOnly: group.data.status === 'archived' || isSuspended,
    }
  }, [group.data, me.data, directory.data, user?.id, group.reload, directory.reload, isSuspended])

  if (group.loading || me.loading) return <LoadingState />
  if (group.error || !ctx) return <ErrorState message={group.error ?? 'Grupo não encontrado ou sem permissão de acesso.'} onRetry={group.reload} />

  const g = ctx.group
  const adminTabs = [
    { id: 'visao-geral', label: 'Visão geral', icon: <LayoutDashboard className="size-4" /> },
    { id: 'participantes', label: 'Participantes', icon: <Users className="size-4" /> },
    { id: 'contribuicoes', label: 'Contribuições', icon: <CalendarCheck className="size-4" /> },
    { id: 'contemplacoes', label: 'Contemplações', icon: <Sparkles className="size-4" /> },
    { id: 'financeiro', label: 'Financeiro', icon: <Wallet className="size-4" /> },
    { id: 'regras', label: 'Regras e documentos', icon: <BookOpen className="size-4" /> },
    { id: 'auditoria', label: 'Auditoria', icon: <History className="size-4" /> },
  ]
  const participantTabs = [
    { id: 'visao-geral', label: 'Minhas contribuições', icon: <LayoutDashboard className="size-4" /> },
    { id: 'contemplacoes', label: 'Contemplações', icon: <Sparkles className="size-4" /> },
    ...(g.show_payment_board ? [{ id: 'quadro', label: 'Quadro de pagamentos', icon: <CalendarCheck className="size-4" /> }] : []),
    { id: 'regras', label: 'Regras e documentos', icon: <BookOpen className="size-4" /> },
  ]
  const tabs = ctx.isAdmin ? adminTabs : participantTabs
  const current = tabs.some((t) => t.id === tab) ? tab : 'visao-geral'

  return (
    <GroupContext.Provider value={ctx}>
      <PageHeader
        back={<Link to="/app/grupos" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-800"><ArrowLeft className="size-4" />Grupos</Link>}
        title={<span className="flex flex-wrap items-center gap-3">{g.name}{g.status === 'archived' && <Badge>Arquivado</Badge>}{ctx.isAdmin && <Badge tone="brand">Administrador</Badge>}</span>}
        description={`${periodicityLabel[g.periodicity]} · ${formatCurrency(g.contribution_amount)} por participante · ${g.duration_periods} períodos`}
        actions={ctx.isAdmin ? (
          <>
            <Link to={`/app/relatorios?grupo=${g.id}`}><Button variant="outline" icon={<FileBarChart className="size-4" />}>Relatórios</Button></Link>
            {!ctx.readOnly && <Link to={`/app/grupos/${g.id}/editar`}><Button variant="secondary" icon={<Pencil className="size-4" />}>Editar</Button></Link>}
          </>
        ) : undefined}
      />
      {g.status === 'archived' && (
        <div className="mb-6"><Notice tone="warning" title="Grupo arquivado">Os dados continuam disponíveis para consulta, mas novas alterações estão bloqueadas até a reativação.</Notice></div>
      )}
      <Tabs items={tabs} value={current} onChange={setTab} />
      {ctx.isAdmin ? (
        <>
          {current === 'visao-geral' && <OverviewTab />}
          {current === 'participantes' && <MembersTab />}
          {current === 'contribuicoes' && <ContributionsTab />}
          {current === 'contemplacoes' && <ContemplationsTab />}
          {current === 'financeiro' && <FinanceTab />}
          {current === 'regras' && <RulesDocsTab />}
          {current === 'auditoria' && <AuditTab />}
        </>
      ) : (
        <>
          {current === 'visao-geral' && <ParticipantOverviewTab />}
          {current === 'contemplacoes' && <ContemplationsTab />}
          {current === 'quadro' && <PaymentBoardTab />}
          {current === 'regras' && <RulesDocsTab />}
        </>
      )}
    </GroupContext.Provider>
  )
}
