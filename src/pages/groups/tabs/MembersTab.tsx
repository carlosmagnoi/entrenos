import { useMemo, useState } from 'react'
import { Copy, History, Link2, MoreHorizontal, Pencil, ShieldCheck, UserMinus, UserPlus, UserCheck } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Avatar, FilterBar, SearchInput } from '@/components/ui/Misc'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useConfirm } from '@/components/feedback/ConfirmDialog'
import { useToast } from '@/components/feedback/Toast'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { invitationService, memberService, type MemberInput } from '@/services/members'
import { contributionService } from '@/services/contributions'
import { contributionStatus, invitationStatus, memberRoleLabel, memberStatus } from '@/domain/labels'
import { effectiveStatus } from '@/domain/finance'
import { formatCompetence, formatCurrency, formatDate, formatDateTime, formatPhone, todaySP } from '@/lib/format'
import { env } from '@/config/env'
import { memberSchema, validate, type FieldErrors } from '@/validations/schemas'
import type { GroupInvitation, GroupMember, MemberStatus } from '@/types/database'
import { useGroup } from '../GroupContext'

export function MembersTab() {
  const { group: g, readOnly, isOwner, reloadDirectory } = useGroup()
  const members = useAsync(() => memberService.list(g.id), [g.id])
  const invitations = useAsync(() => invitationService.list(g.id), [g.id])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('active')
  const [editing, setEditing] = useState<GroupMember | 'new' | null>(null)
  const [inviting, setInviting] = useState<GroupMember | null>(null)
  const [history, setHistory] = useState<GroupMember | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const confirm = useConfirm()
  const { run } = useAction()

  const reloadAll = async () => { await Promise.all([members.reload(), invitations.reload(), reloadDirectory()]) }

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (members.data ?? []).filter((m) =>
      (!statusFilter || m.status === statusFilter) &&
      (!q || m.display_name.toLowerCase().includes(q) || (m.email ?? '').includes(q) || String(m.quota_number ?? '').includes(q)))
  }, [members.data, search, statusFilter])

  const contributors = (members.data ?? []).filter((m) => m.is_contributor && (m.status === 'active' || m.status === 'suspended')).length
  const pendingInvite = (memberId: string) => (invitations.data ?? []).find((i) => i.member_id === memberId && i.status === 'pending' && new Date(i.expires_at) > new Date())

  const changeStatus = async (m: GroupMember, status: MemberStatus) => {
    const labels: Record<MemberStatus, string> = { active: 'Reativar participante', suspended: 'Suspender participante', left: 'Registrar saída', removed: 'Remover participante' }
    const { confirmed, reason } = await confirm({
      title: labels[status],
      message: status === 'left' || status === 'removed'
        ? <>As contribuições futuras ainda não pagas de <strong>{m.display_name}</strong> serão canceladas. O histórico é preservado.</>
        : <>Confirme a alteração da situação de <strong>{m.display_name}</strong>.</>,
      requireReason: true,
      danger: status !== 'active',
      confirmLabel: labels[status],
    })
    if (!confirmed) return
    const ok = await run(() => memberService.setStatus(m.id, status, reason), 'Situação atualizada.')
    if (ok !== undefined) await reloadAll()
  }

  const toggleAdmin = async (m: GroupMember) => {
    const promote = m.role !== 'admin'
    const { confirmed } = await confirm({
      title: promote ? 'Tornar administrador' : 'Remover administração',
      message: promote
        ? <><strong>{m.display_name}</strong> poderá gerenciar participantes, confirmar pagamentos e registrar contemplações neste grupo.</>
        : <><strong>{m.display_name}</strong> deixará de administrar este grupo.</>,
    })
    if (!confirmed) return
    const ok = await run(() => memberService.setRole(m.id, promote ? 'admin' : 'participant'), 'Permissão atualizada.')
    if (ok !== undefined) await reloadAll()
  }

  if (members.loading && !members.data) return <LoadingState />
  if (members.error) return <ErrorState message={members.error} onRetry={members.reload} />

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Participantes"
          description={`${contributors} de ${g.max_participants} vagas ocupadas por contribuintes`}
          action={!readOnly && <Button icon={<UserPlus className="size-4" />} onClick={() => setEditing('new')} disabled={contributors >= g.max_participants}>Cadastrar participante</Button>}
        />
        <FilterBar>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, e-mail ou cota" className="sm:w-72" />
          <Select aria-label="Situação" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} wrapperClassName="sm:w-48">
            <option value="">Todas as situações</option>
            {Object.entries(memberStatus).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </FilterBar>
        <DataTable
          rows={rows}
          rowKey={(m) => m.id}
          empty={<EmptyState title="Nenhum participante encontrado" description="Cadastre os participantes e envie o link de convite para que acompanhem pelo próprio painel." />}
          columns={[
            { key: 'name', header: 'Participante', cell: (m) => (
              <div className="flex items-center gap-3">
                <Avatar name={m.display_name} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900">{m.display_name}</p>
                  <p className="truncate text-xs text-slate-500">{m.email || (m.phone ? formatPhone(m.phone) : 'Sem contato')}</p>
                </div>
              </div>
            ) },
            { key: 'quota', header: 'Cota', cell: (m) => m.quota_number ?? '—', hideOnMobile: true },
            { key: 'joined', header: 'Entrada', cell: (m) => formatDate(m.joined_at), hideOnMobile: true },
            { key: 'role', header: 'Papel', hideOnMobile: true, cell: (m) => (
              <div className="flex flex-wrap gap-1">
                <Badge tone={m.role === 'admin' ? 'brand' : 'neutral'}>{memberRoleLabel[m.role]}</Badge>
                {!m.is_contributor && <Badge>Não contribui</Badge>}
              </div>
            ) },
            { key: 'account', header: 'Acesso', hideOnMobile: true, cell: (m) => m.user_id
              ? <Badge tone="success">Conta vinculada</Badge>
              : pendingInvite(m.id) ? <Badge tone="warning">Convite enviado</Badge> : <Badge>Sem conta</Badge> },
            { key: 'status', header: 'Situação', cell: (m) => <Badge tone={memberStatus[m.status].tone}>{memberStatus[m.status].label}</Badge> },
            { key: 'actions', header: <span className="sr-only">Ações</span>, align: 'right', cell: (m) => (
              <div className="relative inline-block text-left">
                <button className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Ações para ${m.display_name}`} onClick={() => setMenu(menu === m.id ? null : m.id)}>
                  <MoreHorizontal className="size-4" />
                </button>
                {menu === m.id && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenu(null)} />
                    <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 text-sm shadow-lg" onClick={() => setMenu(null)}>
                      <MenuItem icon={<History className="size-4" />} onClick={() => setHistory(m)}>Histórico individual</MenuItem>
                      {!readOnly && <>
                        <MenuItem icon={<Pencil className="size-4" />} onClick={() => setEditing(m)}>Editar dados</MenuItem>
                        {!m.user_id && m.status === 'active' && <MenuItem icon={<Link2 className="size-4" />} onClick={() => setInviting(m)}>Convite por link</MenuItem>}
                        {isOwner && m.user_id && m.user_id !== g.owner_id && m.status === 'active' && (
                          <MenuItem icon={<ShieldCheck className="size-4" />} onClick={() => toggleAdmin(m)}>{m.role === 'admin' ? 'Remover administração' : 'Tornar administrador'}</MenuItem>
                        )}
                        {m.user_id !== g.owner_id && <>
                          {m.status !== 'active' && <MenuItem icon={<UserCheck className="size-4" />} onClick={() => changeStatus(m, 'active')}>Reativar</MenuItem>}
                          {m.status === 'active' && <MenuItem icon={<UserMinus className="size-4" />} onClick={() => changeStatus(m, 'suspended')}>Suspender</MenuItem>}
                          {(m.status === 'active' || m.status === 'suspended') && <>
                            <MenuItem icon={<UserMinus className="size-4" />} onClick={() => changeStatus(m, 'left')}>Registrar saída</MenuItem>
                            <MenuItem danger icon={<UserMinus className="size-4" />} onClick={() => changeStatus(m, 'removed')}>Remover</MenuItem>
                          </>}
                        </>}
                      </>}
                    </div>
                  </>
                )}
              </div>
            ) },
          ]}
        />
      </Card>

      <InvitationsCard invitations={invitations.data ?? []} members={members.data ?? []} onChanged={reloadAll} readOnly={readOnly} />

      {editing && (
        <MemberFormModal member={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={async (m, invite) => {
          setEditing(null)
          await reloadAll()
          if (invite) setInviting(m)
        }} />
      )}
      {inviting && <InviteModal member={inviting} onClose={() => { setInviting(null); void invitations.reload() }} />}
      {history && <MemberHistoryModal member={history} onClose={() => setHistory(null)} />}
    </div>
  )
}

function MenuItem({ icon, children, onClick, danger }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-slate-50 ${danger ? 'text-red-600' : 'text-slate-700'}`}>
      {icon}{children}
    </button>
  )
}

function MemberFormModal({ member, onClose, onSaved }: {
  member: GroupMember | null; onClose: () => void; onSaved: (m: GroupMember, invite: boolean) => void
}) {
  const { group: g } = useGroup()
  const [form, setForm] = useState<MemberInput>({
    display_name: member?.display_name ?? '', email: member?.email ?? '', phone: member?.phone ?? '',
    quota_number: member?.quota_number ?? null, joined_at: member?.joined_at ?? (g.start_date > todaySP() ? g.start_date : todaySP()),
    notes: member?.notes ?? '', is_contributor: member?.is_contributor ?? true,
  })
  const [sendInvite, setSendInvite] = useState(!member)
  const [errors, setErrors] = useState<FieldErrors>({})
  const { run, pending } = useAction()

  const submit = async () => {
    const v = validate(memberSchema, form)
    if (!v.ok) { setErrors(v.errors); return }
    const payload = { ...v.data, email: v.data.email || null, phone: v.data.phone?.replace(/\D/g, '') || null, notes: v.data.notes || null }
    const saved = await run(() => (member ? memberService.update(member.id, payload) : memberService.create(g.id, payload)),
      member ? 'Participante atualizado.' : 'Participante cadastrado.')
    if (saved) onSaved(saved, !member && sendInvite)
  }

  return (
    <Modal open onClose={onClose} title={member ? 'Editar participante' : 'Cadastrar participante'}
      description="Os dados de contato ficam visíveis apenas para administradores do grupo."
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit}>Salvar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input wrapperClassName="sm:col-span-2" label="Nome" required value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} error={errors.display_name} />
        <Input label="E-mail" type="email" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} />
        <Input label="Telefone" inputMode="tel" value={form.phone ? formatPhone(form.phone) : ''} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} error={errors.phone} />
        <Input label="Número da cota" type="number" min={1} value={form.quota_number ?? ''} onChange={(e) => setForm({ ...form, quota_number: e.target.value ? Number(e.target.value) : null })} error={errors.quota_number} />
        <Input label="Data de entrada" type="date" required value={form.joined_at} onChange={(e) => setForm({ ...form, joined_at: e.target.value })} error={errors.joined_at}
          hint="Contribuições são geradas a partir desta data." />
        <Textarea wrapperClassName="sm:col-span-2" label="Observações" value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <div className="space-y-3 sm:col-span-2">
          <Checkbox label="Participa das contribuições" description="Desmarque para quem apenas acompanha (ex.: co-administrador que não contribui)."
            checked={form.is_contributor} onChange={(v) => setForm({ ...form, is_contributor: v })} />
          {!member && <Checkbox label="Gerar link de convite após salvar" description="O participante cria a conta e passa a acompanhar pelo próprio painel."
            checked={sendInvite} onChange={setSendInvite} />}
        </div>
      </div>
    </Modal>
  )
}

function inviteUrl(token: string) {
  return `${env.appUrl}/convite/${token}`
}

function InviteModal({ member, onClose }: { member: GroupMember; onClose: () => void }) {
  const { group: g } = useGroup()
  const [email, setEmail] = useState(member.email ?? '')
  const [days, setDays] = useState(14)
  const [invite, setInvite] = useState<GroupInvitation | null>(null)
  const { run, pending } = useAction()
  const toast = useToast()

  const create = async () => {
    const inv = await run(() => invitationService.create(member.id, email || null, days), 'Link de convite gerado.')
    if (inv) setInvite(inv)
  }
  const copy = async () => {
    if (!invite) return
    try {
      await navigator.clipboard.writeText(inviteUrl(invite.token))
      toast.success('Link copiado.')
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.')
    }
  }
  const message = invite
    ? `Olá, ${member.display_name}! Você foi convidado(a) para acompanhar o grupo "${g.name}" no EntreNós. Acesse: ${inviteUrl(invite.token)}`
    : ''

  return (
    <Modal open onClose={onClose} title="Convite por link exclusivo" description={`Para ${member.display_name}`}
      footer={<Button variant="outline" onClick={onClose}>Fechar</Button>}>
      {!invite ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Gere um link de uso único. Ao abrir o link e entrar (ou criar conta), a pessoa fica vinculada a esta vaga. Links anteriores deste participante são revogados.</p>
          <Input label="E-mail do convidado (opcional, para controle)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Select label="Validade" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} dias</option>)}
          </Select>
          <Button fullWidth loading={pending} onClick={create} icon={<Link2 className="size-4" />}>Gerar link</Button>
          <p className="text-xs text-slate-500">O envio automático por e-mail ou WhatsApp ainda não está disponível. Copie o link e envie pelo canal de sua preferência.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <Notice title="Link gerado">Válido até {formatDateTime(invite.expires_at)}. Compartilhe somente com {member.display_name}.</Notice>
          <div className="flex gap-2">
            <input readOnly value={inviteUrl(invite.token)} className="h-11 flex-1 truncate rounded-xl border border-line bg-slate-50 px-3 text-sm" onFocus={(e) => e.target.select()} aria-label="Link do convite" />
            <Button onClick={copy} icon={<Copy className="size-4" />}>Copiar</Button>
          </div>
          <Textarea label="Mensagem sugerida" readOnly value={message} onFocus={(e) => e.target.select()} />
          <a className="inline-flex text-sm font-medium text-brand-700 hover:text-brand-900" target="_blank" rel="noreferrer"
            href={`https://wa.me/${member.phone ? '55' + member.phone.replace(/\D/g, '') : ''}?text=${encodeURIComponent(message)}`}>
            Abrir no WhatsApp (envio manual)
          </a>
        </div>
      )}
    </Modal>
  )
}

function InvitationsCard({ invitations, members, onChanged, readOnly }: {
  invitations: GroupInvitation[]; members: GroupMember[]; onChanged: () => Promise<void>; readOnly: boolean
}) {
  const names = new Map(members.map((m) => [m.id, m.display_name]))
  const confirm = useConfirm()
  const { run } = useAction()
  const now = new Date()

  const revoke = async (inv: GroupInvitation) => {
    const { confirmed } = await confirm({ title: 'Revogar convite', message: 'O link deixará de funcionar imediatamente.', danger: true, confirmLabel: 'Revogar' })
    if (!confirmed) return
    const ok = await run(() => invitationService.revoke(inv.id), 'Convite revogado.')
    if (ok !== undefined) await onChanged()
  }

  return (
    <Card>
      <CardHeader title="Convites" description="Acompanhe a confirmação dos convites enviados." />
      <DataTable
        rows={invitations}
        rowKey={(i) => i.id}
        pageSize={5}
        empty={<p className="px-5 pb-6 pt-3 text-sm text-slate-500">Nenhum convite gerado ainda.</p>}
        columns={[
          { key: 'member', header: 'Participante', cell: (i) => names.get(i.member_id) ?? '—' },
          { key: 'email', header: 'E-mail', cell: (i) => i.email ?? '—', hideOnMobile: true },
          { key: 'created', header: 'Gerado em', cell: (i) => formatDateTime(i.created_at), hideOnMobile: true },
          { key: 'expires', header: 'Validade', cell: (i) => formatDateTime(i.expires_at), hideOnMobile: true },
          { key: 'status', header: 'Situação', cell: (i) => {
            const st = i.status === 'pending' && new Date(i.expires_at) < now ? 'expired' : i.status
            return <Badge tone={invitationStatus[st].tone}>{invitationStatus[st].label}</Badge>
          } },
          { key: 'a', header: <span className="sr-only">Ações</span>, align: 'right', cell: (i) => i.status === 'pending' && new Date(i.expires_at) > now && !readOnly
            ? <Button size="sm" variant="ghost" onClick={() => revoke(i)}>Revogar</Button> : null },
        ]}
      />
    </Card>
  )
}

function MemberHistoryModal({ member, onClose }: { member: GroupMember; onClose: () => void }) {
  const today = todaySP()
  const rows = useAsync(() => contributionService.list({ memberId: member.id }), [member.id])
  return (
    <Modal open onClose={onClose} size="lg" title={`Histórico — ${member.display_name}`}
      description={`Entrada em ${formatDate(member.joined_at)}${member.left_at ? ` · saída em ${formatDate(member.left_at)}` : ''}`}>
      {rows.loading ? <LoadingState /> : rows.error ? <ErrorState message={rows.error} onRetry={rows.reload} /> : (
        <DataTable
          rows={rows.data ?? []}
          rowKey={(r) => r.id}
          pageSize={12}
          empty={<EmptyState title="Sem contribuições geradas" />}
          columns={[
            { key: 'c', header: 'Competência', cell: (r) => formatCompetence(r.competence) },
            { key: 'd', header: 'Vencimento', cell: (r) => formatDate(r.due_date) },
            { key: 'v', header: 'Valor', align: 'right', cell: (r) => formatCurrency(r.expected_amount) },
            { key: 'p', header: 'Pago', align: 'right', cell: (r) => formatCurrency(r.paid_amount), hideOnMobile: true },
            { key: 's', header: 'Situação', cell: (r) => { const s = contributionStatus[effectiveStatus(r.status, r.due_date, today)]; return <Badge tone={s.tone}>{s.label}</Badge> } },
          ]}
        />
      )}
    </Modal>
  )
}
