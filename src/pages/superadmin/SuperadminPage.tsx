import { useMemo, useState } from 'react'
import { Activity, CreditCard, FolderKanban, ScrollText, UserX, Users } from 'lucide-react'
import { PageHeader, SearchInput, Tabs, FilterBar } from '@/components/ui/Misc'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input, Select, Textarea, Checkbox } from '@/components/ui/Field'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useConfirm } from '@/components/feedback/ConfirmDialog'
import { CHART_COLORS, DonutChart } from '@/components/charts/Charts'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { useQueryParam } from '@/hooks/useQueryParam'
import { useAuth } from '@/contexts/AuthContext'
import { superadminService } from '@/services/superadmin'
import { auditService } from '@/services/audit'
import { auditActionLabel, entityTypeLabel, periodicityLabel, subscriptionStatusLabel } from '@/domain/labels'
import { formatCurrency, formatDateTime } from '@/lib/format'
import type { AuditLog, Plan, Profile, Subscription, SubscriptionStatus } from '@/types/database'
import { AuditDetailModal } from '@/pages/app/AuditDetail'

export function SuperadminPage() {
  const [tab, setTab] = useQueryParam('aba', 'visao-geral')
  return (
    <>
      <PageHeader title="Plataforma" description="Área exclusiva do superadministrador do EntreNós." />
      <Tabs value={tab} onChange={setTab} items={[
        { id: 'visao-geral', label: 'Indicadores', icon: <Activity className="size-4" /> },
        { id: 'usuarios', label: 'Usuários', icon: <Users className="size-4" /> },
        { id: 'grupos', label: 'Grupos', icon: <FolderKanban className="size-4" /> },
        { id: 'planos', label: 'Planos e assinaturas', icon: <CreditCard className="size-4" /> },
        { id: 'logs', label: 'Logs administrativos', icon: <ScrollText className="size-4" /> },
      ]} />
      {tab === 'visao-geral' && <StatsTab />}
      {tab === 'usuarios' && <UsersTab />}
      {tab === 'grupos' && <GroupsTab />}
      {tab === 'planos' && <PlansTab />}
      {tab === 'logs' && <LogsTab />}
    </>
  )
}

function StatsTab() {
  const stats = useAsync(() => superadminService.stats(), [])
  const plans = useAsync(() => superadminService.plans(), [])
  if (stats.loading) return <LoadingState />
  if (stats.error || !stats.data) return <ErrorState message={stats.error ?? 'Sem dados.'} onRetry={stats.reload} />
  const s = stats.data
  const names = Object.fromEntries((plans.data ?? []).map((p) => [p.code, p.name]))
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Usuários cadastrados" value={s.users_total} hint={`${s.new_users_30d} nos últimos 30 dias`} icon={<Users className="size-5" />} />
        <StatCard label="Contas suspensas" value={s.users_suspended} icon={<UserX className="size-5" />} tone="danger" />
        <StatCard label="Grupos ativos" value={s.groups_active} hint={`${s.groups_archived} arquivados`} icon={<FolderKanban className="size-5" />} tone="info" />
        <StatCard label="Participantes" value={s.members_total} hint={`${s.contributions_total} contribuições · ${s.payments_confirmed} pagamentos`} icon={<Activity className="size-5" />} tone="success" />
      </div>
      <Card className="max-w-xl">
        <CardHeader title="Assinaturas por plano" />
        <CardBody>
          <DonutChart data={Object.entries(s.subscriptions_by_plan).map(([k, v], i) => ({ name: names[k] ?? k, value: v, color: CHART_COLORS.series[i % CHART_COLORS.series.length] }))} />
        </CardBody>
      </Card>
    </div>
  )
}

function UsersTab() {
  const { user } = useAuth()
  const users = useAsync(() => Promise.all([superadminService.users(), superadminService.subscriptions(), superadminService.plans()]), [])
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<{ profile: Profile; sub: Subscription | undefined } | null>(null)
  const confirm = useConfirm()
  const { run } = useAction()

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (users.data?.[0] ?? []).filter((u) => !q || u.full_name.toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q))
  }, [users.data, search])
  const subs = new Map((users.data?.[1] ?? []).map((s) => [s.user_id, s]))
  const planNames = Object.fromEntries((users.data?.[2] ?? []).map((p) => [p.code, p.name]))

  const toggleStatus = async (u: Profile) => {
    const suspend = u.account_status === 'active'
    const { confirmed, reason } = await confirm({
      title: suspend ? 'Suspender conta' : 'Reativar conta', danger: suspend, requireReason: true, minReasonLength: 10,
      reasonLabel: 'Motivo (conforme termos de uso)',
      message: suspend
        ? <>A conta de <strong>{u.full_name || u.email}</strong> ficará impedida de realizar alterações. Os dados dos grupos são preservados.</>
        : <>A conta de <strong>{u.full_name || u.email}</strong> voltará a operar normalmente.</>,
      confirmLabel: suspend ? 'Suspender' : 'Reativar',
    })
    if (!confirmed) return
    const ok = await run(() => superadminService.setAccountStatus(u.id, suspend ? 'suspended' : 'active', reason), suspend ? 'Conta suspensa.' : 'Conta reativada.')
    if (ok !== undefined) await users.reload()
  }

  if (users.loading) return <LoadingState />
  if (users.error) return <ErrorState message={users.error} onRetry={users.reload} />

  return (
    <Card>
      <FilterBar><SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome ou e-mail" className="sm:w-80" /></FilterBar>
      <DataTable
        rows={rows}
        rowKey={(u) => u.id}
        pageSize={15}
        empty={<EmptyState title="Nenhum usuário encontrado" />}
        columns={[
          { key: 'n', header: 'Usuário', cell: (u) => <div><p className="font-medium text-slate-900">{u.full_name || '—'}</p><p className="text-xs text-slate-500">{u.email}</p></div> },
          { key: 'p', header: 'Plano', cell: (u) => planNames[subs.get(u.id)?.plan_code ?? ''] ?? '—', hideOnMobile: true },
          { key: 'r', header: 'Perfil', cell: (u) => u.platform_role === 'superadmin' ? <Badge tone="brand">Superadmin</Badge> : 'Usuário', hideOnMobile: true },
          { key: 'c', header: 'Cadastro', cell: (u) => formatDateTime(u.created_at), hideOnMobile: true },
          { key: 's', header: 'Situação', cell: (u) => <Badge tone={u.account_status === 'active' ? 'success' : 'danger'}>{u.account_status === 'active' ? 'Ativa' : 'Suspensa'}</Badge> },
          { key: 'a', header: <span className="sr-only">Ações</span>, align: 'right', cell: (u) => (
            <div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" onClick={() => setEditing({ profile: u, sub: subs.get(u.id) })}>Plano</Button>
              {u.id !== user?.id && <Button size="sm" variant="ghost" className={u.account_status === 'active' ? 'text-red-600' : ''} onClick={() => toggleStatus(u)}>{u.account_status === 'active' ? 'Suspender' : 'Reativar'}</Button>}
            </div>
          ) },
        ]}
      />
      {editing && <SubscriptionModal profile={editing.profile} sub={editing.sub} plans={users.data?.[2] ?? []} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await users.reload() }} />}
    </Card>
  )
}

function SubscriptionModal({ profile, sub, plans, onClose, onSaved }: { profile: Profile; sub?: Subscription; plans: Plan[]; onClose: () => void; onSaved: () => void }) {
  const [plan, setPlan] = useState(sub?.plan_code ?? 'free')
  const [status, setStatus] = useState<SubscriptionStatus>(sub?.status ?? 'active')
  const [groups, setGroups] = useState(sub?.custom_max_groups?.toString() ?? '')
  const [participants, setParticipants] = useState(sub?.custom_max_participants?.toString() ?? '')
  const [notes, setNotes] = useState(sub?.notes ?? '')
  const { run, pending } = useAction()
  const submit = async () => {
    const ok = await run(() => superadminService.updateSubscription(profile.id, plan, status, groups ? Number(groups) : null, participants ? Number(participants) : null, notes), 'Assinatura atualizada.')
    if (ok !== undefined) onSaved()
  }
  return (
    <Modal open onClose={onClose} title="Assinatura" description={profile.full_name || profile.email || ''}
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit}>Salvar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Plano" value={plan} onChange={(e) => setPlan(e.target.value)}>{plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</Select>
        <Select label="Situação" value={status} onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}>
          {Object.entries(subscriptionStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Input label="Limite de grupos (personalizado)" type="number" min={0} value={groups} onChange={(e) => setGroups(e.target.value)} hint="Vazio = limite do plano" />
        <Input label="Limite de participantes (personalizado)" type="number" min={0} value={participants} onChange={(e) => setParticipants(e.target.value)} hint="Vazio = limite do plano" />
        <Textarea wrapperClassName="sm:col-span-2" label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="sm:col-span-2"><Notice>Nenhuma cobrança real é realizada. Esta alteração apenas ajusta os limites da conta.</Notice></div>
      </div>
    </Modal>
  )
}

function GroupsTab() {
  const groups = useAsync(() => superadminService.groups(), [])
  const [search, setSearch] = useState('')
  const rows = (groups.data ?? []).filter((g) => !search || `${g.name} ${g.owner_name} ${g.owner_email}`.toLowerCase().includes(search.toLowerCase()))
  if (groups.loading) return <LoadingState />
  if (groups.error) return <ErrorState message={groups.error} onRetry={groups.reload} />
  return (
    <Card>
      <FilterBar><SearchInput value={search} onChange={setSearch} placeholder="Buscar grupo ou responsável" className="sm:w-80" /></FilterBar>
      <DataTable
        rows={rows}
        rowKey={(g) => g.id}
        pageSize={15}
        empty={<EmptyState title="Nenhum grupo" />}
        columns={[
          { key: 'n', header: 'Grupo', cell: (g) => <span className="font-medium text-slate-900">{g.name}</span> },
          { key: 'o', header: 'Responsável', cell: (g) => <div><p>{g.owner_name}</p><p className="text-xs text-slate-500">{g.owner_email}</p></div>, hideOnMobile: true },
          { key: 'p', header: 'Participantes', align: 'right', cell: (g) => g.participants },
          { key: 'v', header: 'Contribuição', align: 'right', cell: (g) => `${formatCurrency(g.contribution_amount)} · ${periodicityLabel[g.periodicity]}`, hideOnMobile: true },
          { key: 'c', header: 'Criado em', cell: (g) => formatDateTime(g.created_at), hideOnMobile: true },
          { key: 's', header: 'Situação', cell: (g) => <Badge tone={g.status === 'active' ? 'success' : 'neutral'}>{g.status === 'active' ? 'Ativo' : 'Arquivado'}</Badge> },
        ]}
      />
    </Card>
  )
}

function PlansTab() {
  const plans = useAsync(() => superadminService.plans(), [])
  const [editing, setEditing] = useState<Plan | null>(null)
  if (plans.loading) return <LoadingState />
  if (plans.error) return <ErrorState message={plans.error} onRetry={plans.reload} />
  return (
    <div className="space-y-4">
      <Notice>Preparado para cobrança recorrente futura. Nenhum pagamento é processado hoje; preços servem apenas para exibição.</Notice>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(plans.data ?? []).map((p) => (
          <Card key={p.code} className="p-5">
            <div className="flex items-start justify-between">
              <p className="font-semibold text-slate-900">{p.name}</p>
              <Badge tone={p.is_active ? 'success' : 'neutral'}>{p.is_active ? 'Ativo' : 'Inativo'}</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">{p.description}</p>
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Grupos</dt><dd>{p.max_groups ?? 'Personalizado'}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Participantes</dt><dd>{p.max_participants ?? 'Personalizado'}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Preço</dt><dd>{formatCurrency(p.price_monthly)}</dd></div>
            </dl>
            <Button size="sm" variant="outline" className="mt-4" fullWidth onClick={() => setEditing(p)}>Editar</Button>
          </Card>
        ))}
      </div>
      {editing && <PlanModal plan={editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await plans.reload() }} />}
    </div>
  )
}

function PlanModal({ plan, onClose, onSaved }: { plan: Plan; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: plan.name, description: plan.description ?? '', max_groups: plan.max_groups?.toString() ?? '',
    max_participants: plan.max_participants?.toString() ?? '', price_monthly: String(plan.price_monthly), is_active: plan.is_active,
    features: (plan.features ?? []).join('\n'),
  })
  const { run, pending } = useAction()
  const submit = async () => {
    const ok = await run(() => superadminService.updatePlan(plan.code, {
      name: form.name, description: form.description, is_active: form.is_active,
      max_groups: form.max_groups ? Number(form.max_groups) : null, max_participants: form.max_participants ? Number(form.max_participants) : null,
      price_monthly: Number(form.price_monthly.replace(',', '.')) || 0, features: form.features.split('\n').map((f) => f.trim()).filter(Boolean),
    }), 'Plano atualizado.')
    if (ok !== undefined) onSaved()
  }
  return (
    <Modal open onClose={onClose} title={`Plano ${plan.name}`} description="Alterações de limites valem imediatamente para novas operações."
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit}>Salvar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Preço mensal (R$)" inputMode="decimal" value={form.price_monthly} onChange={(e) => setForm({ ...form, price_monthly: e.target.value })} />
        <Input label="Máx. grupos" type="number" min={0} value={form.max_groups} onChange={(e) => setForm({ ...form, max_groups: e.target.value })} hint="Vazio = personalizado" />
        <Input label="Máx. participantes" type="number" min={0} value={form.max_participants} onChange={(e) => setForm({ ...form, max_participants: e.target.value })} hint="Vazio = personalizado" />
        <Input wrapperClassName="sm:col-span-2" label="Descrição" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Textarea wrapperClassName="sm:col-span-2" label="Recursos (um por linha)" value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} />
        <div className="sm:col-span-2"><Checkbox label="Plano ativo (exibido na página inicial)" checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} /></div>
      </div>
    </Modal>
  )
}

function LogsTab() {
  const [entity, setEntity] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [selected, setSelected] = useState<AuditLog | null>(null)
  const logs = useAsync(() => auditService.list({ entityType: entity || undefined, from: from || undefined, to: to || undefined, limit: 1000 }), [entity, from, to])
  return (
    <Card>
      <FilterBar>
        <Select label="Registro" value={entity} onChange={(e) => setEntity(e.target.value)} wrapperClassName="sm:w-52">
          <option value="">Todos</option>
          {Object.entries(entityTypeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Input label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} wrapperClassName="sm:w-40" />
        <Input label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} wrapperClassName="sm:w-40" />
      </FilterBar>
      {logs.loading ? <LoadingState /> : logs.error ? <ErrorState message={logs.error} onRetry={logs.reload} /> : (
        <DataTable
          rows={logs.data ?? []}
          rowKey={(l) => String(l.id)}
          pageSize={20}
          onRowClick={setSelected}
          empty={<EmptyState title="Nenhum log encontrado" />}
          columns={[
            { key: 'w', header: 'Data e hora', cell: (l) => <span className="tabular whitespace-nowrap">{formatDateTime(l.created_at)}</span> },
            { key: 'a', header: 'Operação', cell: (l) => auditActionLabel(l.action) },
            { key: 'e', header: 'Registro', cell: (l) => <Badge>{entityTypeLabel[l.entity_type] ?? l.entity_type}</Badge>, hideOnMobile: true },
            { key: 'u', header: 'Usuário', cell: (l) => <span className="font-mono text-xs">{l.actor_id?.slice(0, 8) ?? 'sistema'}</span>, hideOnMobile: true },
            { key: 'r', header: 'Motivo', cell: (l) => <span className="line-clamp-1 max-w-xs text-slate-500">{l.reason ?? '—'}</span>, hideOnMobile: true },
          ]}
        />
      )}
      {selected && <AuditDetailModal log={selected} onClose={() => setSelected(null)} />}
    </Card>
  )
}
