import { useMemo, useState } from 'react'
import { CalendarDays, Gift, Pencil, Plus, Sparkles, XCircle } from 'lucide-react'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useConfirm } from '@/components/feedback/ConfirmDialog'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { contemplationService, type ContemplationInput } from '@/services/contemplations'
import { transactionService } from '@/services/transactions'
import { contemplationMethodLabel, contemplationStatus } from '@/domain/labels'
import { formatCurrency, formatDate, formatDateTime, todaySP } from '@/lib/format'
import { contemplationSchema, validate, type FieldErrors } from '@/validations/schemas'
import { toNumber, type Contemplation, type ContemplationMethod, type ContemplationStatus } from '@/types/database'
import { useGroup } from '../GroupContext'

export function ContemplationsTab() {
  const { group: g, isAdmin, readOnly, memberName } = useGroup()
  const data = useAsync(() => contemplationService.list([g.id]), [g.id])
  const [editing, setEditing] = useState<Contemplation | 'new' | null>(null)
  const [payout, setPayout] = useState<Contemplation | null>(null)
  const confirm = useConfirm()
  const { run } = useAction()

  const { upcoming, history } = useMemo(() => {
    const all = data.data ?? []
    return {
      upcoming: all.filter((c) => c.status === 'scheduled'),
      history: all.filter((c) => c.status !== 'scheduled').sort((a, b) => (b.contemplated_on ?? b.created_at).localeCompare(a.contemplated_on ?? a.created_at)),
    }
  }, [data.data])

  const cancel = async (c: Contemplation) => {
    const { confirmed, reason } = await confirm({
      title: 'Cancelar contemplação', danger: true, requireReason: true, confirmLabel: 'Cancelar contemplação',
      message: <>A contemplação de <strong>{memberName(c.member_id)}</strong> será marcada como cancelada. O registro permanece no histórico.</>,
    })
    if (!confirmed) return
    const ok = await run(() => contemplationService.cancel(c.id, reason), 'Contemplação cancelada.')
    if (ok) await data.reload()
  }

  if (data.loading && !data.data) return <LoadingState />
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />

  const canEdit = isAdmin && !readOnly

  return (
    <div className="space-y-6">
      <Notice>
        Modalidade prevista nas regras: <strong>{contemplationMethodLabel[g.contemplation_method]}</strong>. A plataforma apenas registra os resultados definidos pelo grupo — não realiza sorteios nem garante contemplações.
      </Notice>
      <Card>
        <CardHeader title="Calendário de contemplações" description="Contemplações previstas, em ordem de data."
          action={canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Registrar contemplação</Button>} />
        <CardBody>
          {upcoming.length === 0 ? (
            <EmptyState className="py-6" icon={<CalendarDays className="size-6" />} title="Nenhuma contemplação prevista" description={canEdit ? 'Registre as contemplações previstas conforme as regras do grupo.' : undefined} />
          ) : (
            <ol className="relative space-y-4 border-l-2 border-brand-100 pl-6">
              {upcoming.map((c) => (
                <li key={c.id} className="relative">
                  <span className="absolute -left-[31px] top-1 grid size-4 place-items-center rounded-full bg-white ring-2 ring-brand-500" />
                  <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-line p-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{memberName(c.member_id)}</p>
                      <p className="text-xs text-slate-500">
                        {c.scheduled_date ? `Previsto para ${formatDate(c.scheduled_date)}` : 'Data a definir'}
                        {c.period_number ? ` · ${c.period_number}º período` : ''} · {contemplationMethodLabel[c.method]}
                      </p>
                      {c.notes && <p className="mt-1 text-xs text-slate-500">{c.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular text-sm font-medium">{formatCurrency(c.expected_amount)}</span>
                      <Badge tone="info">Prevista</Badge>
                      {canEdit && <>
                        <Button size="sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(c)}><Pencil className="size-4" /></Button>
                        <Button size="sm" variant="ghost" aria-label="Cancelar" onClick={() => cancel(c)}><XCircle className="size-4" /></Button>
                      </>}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Histórico de contemplados" />
        <DataTable
          rows={history}
          rowKey={(c) => c.id}
          empty={<EmptyState className="py-8" icon={<Sparkles className="size-6" />} title="Nenhuma contemplação registrada ainda" />}
          columns={[
            { key: 'n', header: 'Participante', cell: (c) => <span className="font-medium text-slate-900">{memberName(c.member_id)}</span> },
            { key: 'd', header: 'Data', cell: (c) => formatDate(c.contemplated_on) },
            { key: 'v', header: 'Valor previsto', align: 'right', cell: (c) => formatCurrency(c.expected_amount) },
            { key: 'm', header: 'Método', cell: (c) => contemplationMethodLabel[c.method], hideOnMobile: true },
            { key: 'r', header: 'Lançado em', cell: (c) => formatDateTime(c.created_at), hideOnMobile: true },
            { key: 's', header: 'Situação', cell: (c) => <Badge tone={contemplationStatus[c.status].tone}>{contemplationStatus[c.status].label}</Badge> },
            { key: 'a', header: <span className="sr-only">Ações</span>, align: 'right', cell: (c) => canEdit && c.status === 'contemplated' ? (
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="secondary" icon={<Gift className="size-4" />} onClick={() => setPayout(c)}>Valor entregue</Button>
                <Button size="sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(c)}><Pencil className="size-4" /></Button>
                <Button size="sm" variant="ghost" aria-label="Cancelar" onClick={() => cancel(c)}><XCircle className="size-4" /></Button>
              </div>
            ) : c.status === 'cancelled' && c.cancelled_reason ? <span className="text-xs text-slate-500">{c.cancelled_reason}</span> : null },
          ]}
        />
      </Card>

      {editing && <ContemplationModal item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await data.reload() }} />}
      {payout && <PayoutModal item={payout} onClose={() => setPayout(null)} onSaved={async () => { setPayout(null); await data.reload() }} />}
    </div>
  )
}

function ContemplationModal({ item, onClose, onSaved }: { item: Contemplation | null; onClose: () => void; onSaved: () => void }) {
  const { group: g, directory } = useGroup()
  const contributors = directory.filter((d) => d.is_contributor && d.status !== 'removed')
  const suggested = toNumber(g.contribution_amount) * contributors.filter((d) => d.status === 'active').length
  const [form, setForm] = useState<ContemplationInput>({
    member_id: item?.member_id ?? '', period_number: item?.period_number ?? null, scheduled_date: item?.scheduled_date ?? null,
    contemplated_on: item?.contemplated_on ?? null, expected_amount: item ? toNumber(item.expected_amount) : suggested,
    status: item?.status ?? 'scheduled', method: item?.method ?? g.contemplation_method, notes: item?.notes ?? '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const { run, pending } = useAction()

  const submit = async () => {
    const v = validate(contemplationSchema, { ...form, expected_amount: toNumber(form.expected_amount), notes: form.notes || null })
    if (!v.ok) { setErrors(v.errors); return }
    const payload = { ...v.data, scheduled_date: v.data.scheduled_date || null, contemplated_on: v.data.contemplated_on || null }
    const ok = await run(() => (item ? contemplationService.update(item.id, payload) : contemplationService.create(g.id, payload)),
      item ? 'Contemplação atualizada.' : 'Contemplação registrada.')
    if (ok) onSaved()
  }

  return (
    <Modal open onClose={onClose} title={item ? 'Editar contemplação' : 'Registrar contemplação'}
      description="Registre conforme as regras definidas pelo grupo. Toda alteração fica na auditoria."
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit}>Salvar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select wrapperClassName="sm:col-span-2" label="Participante" required value={form.member_id} onChange={(e) => setForm({ ...form, member_id: e.target.value })} error={errors.member_id}>
          <option value="">Selecione</option>
          {contributors.map((d) => <option key={d.member_id} value={d.member_id}>{d.display_name}{d.quota_number ? ` (cota ${d.quota_number})` : ''}</option>)}
        </Select>
        <Select label="Situação" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ContemplationStatus })}>
          <option value="scheduled">Prevista</option>
          <option value="contemplated">Contemplado</option>
        </Select>
        <Select label="Método utilizado" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as ContemplationMethod })}>
          {Object.entries(contemplationMethodLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Input label="Data prevista" type="date" value={form.scheduled_date ?? ''} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value || null })} />
        <Input label="Data da contemplação" type="date" value={form.contemplated_on ?? ''} onChange={(e) => setForm({ ...form, contemplated_on: e.target.value || null })}
          error={errors.contemplated_on} required={form.status === 'contemplated'} />
        <Input label="Período (opcional)" type="number" min={1} max={g.duration_periods} value={form.period_number ?? ''}
          onChange={(e) => setForm({ ...form, period_number: e.target.value ? Number(e.target.value) : null })} />
        <MoneyInput label="Valor previsto" value={toNumber(form.expected_amount)} onChange={(v) => setForm({ ...form, expected_amount: v })} error={errors.expected_amount} />
        <Textarea wrapperClassName="sm:col-span-2" label="Observações" value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })}
          placeholder="Ex.: resultado definido em reunião com todos os participantes, ata anexada." />
      </div>
    </Modal>
  )
}

function PayoutModal({ item, onClose, onSaved }: { item: Contemplation; onClose: () => void; onSaved: () => void }) {
  const { group: g, memberName } = useGroup()
  const [amount, setAmount] = useState(toNumber(item.expected_amount))
  const [date, setDate] = useState(todaySP())
  const [description, setDescription] = useState(`Valor destinado a ${memberName(item.member_id)}`)
  const { run, pending } = useAction()
  const submit = async () => {
    const ok = await run(() => transactionService.register({
      groupId: g.id, type: 'payout', amount, occurredOn: date, description, contemplationId: item.id,
    }), 'Valor destinado registrado.')
    if (ok) onSaved()
  }
  return (
    <Modal open onClose={onClose} title="Registrar valor entregue" description={memberName(item.member_id)}
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit} disabled={amount <= 0 || description.trim().length < 3}>Registrar</Button></>}>
      <div className="space-y-4">
        <Notice>Registre somente valores efetivamente entregues fora da plataforma. O lançamento entra no financeiro do grupo e não pode ser apagado, apenas estornado.</Notice>
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Valor" required value={amount} onChange={setAmount} />
          <Input label="Data" type="date" required max={todaySP()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Input label="Descrição" required value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
    </Modal>
  )
}
