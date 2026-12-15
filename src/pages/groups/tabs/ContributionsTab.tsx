import { useMemo, useState } from 'react'
import { CheckCircle2, FileText, Paperclip } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { FilterBar, SearchInput } from '@/components/ui/Misc'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useConfirm } from '@/components/feedback/ConfirmDialog'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { contributionService, paymentService } from '@/services/contributions'
import { documentService, validateUpload } from '@/services/documents'
import { contributionTotals, effectiveStatus } from '@/domain/finance'
import { contributionStatus, paymentMethodLabel, paymentStatus } from '@/domain/labels'
import { formatCompetence, formatCurrency, formatDate, formatDateTime, todaySP } from '@/lib/format'
import { paymentSchema, validate, type FieldErrors } from '@/validations/schemas'
import { toNumber, type ContributionView, type PaymentMethod } from '@/types/database'
import { useGroup } from '../GroupContext'
import { DocumentLink } from './RulesDocsTab'

export function ContributionsTab() {
  const { group: g, directory, readOnly } = useGroup()
  const today = todaySP()
  const data = useAsync(() => contributionService.list({ groupIds: [g.id] }), [g.id])
  const schedules = useAsync(() => contributionService.schedules(g.id), [g.id])
  const [period, setPeriod] = useState('')
  const [member, setMember] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [paying, setPaying] = useState<ContributionView | null>(null)
  const [detail, setDetail] = useState<ContributionView | null>(null)

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data.data ?? []).filter((c) =>
      (!period || String(c.period_number) === period) &&
      (!member || c.member_id === member) &&
      (!status || effectiveStatus(c.status, c.due_date, today) === status) &&
      (!q || c.member_name.toLowerCase().includes(q)))
  }, [data.data, period, member, status, search, today])
  const totals = contributionTotals(rows, today)

  if (data.loading && !data.data) return <LoadingState />
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />

  return (
    <>
      <Card>
        <FilterBar>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar participante" className="sm:w-60" />
          <Select aria-label="Competência" value={period} onChange={(e) => setPeriod(e.target.value)} wrapperClassName="sm:w-56">
            <option value="">Todas as competências</option>
            {(schedules.data ?? []).map((s) => <option key={s.id} value={s.period_number}>{s.period_number}º · {formatCompetence(s.competence)}</option>)}
          </Select>
          <Select aria-label="Participante" value={member} onChange={(e) => setMember(e.target.value)} wrapperClassName="sm:w-60">
            <option value="">Todos os participantes</option>
            {directory.filter((d) => d.is_contributor).map((d) => <option key={d.member_id} value={d.member_id}>{d.display_name}</option>)}
          </Select>
          <Select aria-label="Situação" value={status} onChange={(e) => setStatus(e.target.value)} wrapperClassName="sm:w-40">
            <option value="">Todas</option>
            {Object.entries(contributionStatus).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </FilterBar>
        <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-sm sm:grid-cols-4">
          {[
            ['Esperado', totals.expected, 'text-slate-900'], ['Confirmado', totals.confirmed, 'text-emerald-700'],
            ['Pendente', totals.pending, 'text-amber-700'], ['Em atraso', totals.overdue, 'text-red-700'],
          ].map(([l, v, c]) => (
            <div key={l as string} className="bg-white px-5 py-3">
              <p className="text-xs text-slate-500">{l}</p>
              <p className={`tabular font-semibold ${c}`}>{formatCurrency(v as number)}</p>
            </div>
          ))}
        </div>
        <DataTable
          rows={rows}
          rowKey={(c) => c.id}
          pageSize={15}
          onRowClick={setDetail}
          empty={<EmptyState title="Nenhuma contribuição encontrada" description="Se o calendário ainda não foi gerado, use “Gerar contribuições” na Visão geral." />}
          columns={[
            { key: 'm', header: 'Participante', cell: (c) => <span className="font-medium text-slate-900">{c.member_name}</span> },
            { key: 'c', header: 'Competência', cell: (c) => formatCompetence(c.competence) },
            { key: 'd', header: 'Vencimento', cell: (c) => formatDate(c.due_date), hideOnMobile: true },
            { key: 'v', header: 'Valor previsto', align: 'right', cell: (c) => formatCurrency(c.expected_amount) },
            { key: 'p', header: 'Pago em', cell: (c) => formatDate(c.paid_at), hideOnMobile: true },
            { key: 's', header: 'Situação', cell: (c) => {
              const s = contributionStatus[effectiveStatus(c.status, c.due_date, today)]
              return <span className="flex items-center gap-1.5"><Badge tone={s.tone}>{s.label}</Badge>{toNumber(c.paid_amount) > 0 && c.status !== 'paid' && <Badge tone="info">Parcial</Badge>}</span>
            } },
            { key: 'a', header: <span className="sr-only">Ações</span>, align: 'right', cell: (c) =>
              !readOnly && c.status !== 'paid' && c.status !== 'cancelled'
                ? <Button size="sm" variant="secondary" icon={<CheckCircle2 className="size-4" />} onClick={(e) => { e.stopPropagation(); setPaying(c) }}>Confirmar</Button>
                : null },
          ]}
        />
      </Card>
      {paying && <ConfirmPaymentModal contribution={paying} onClose={() => setPaying(null)} onDone={async () => { setPaying(null); await data.reload() }} />}
      {detail && <ContributionDetailModal contribution={detail} onClose={() => setDetail(null)} onChanged={async () => { await data.reload() }}
        onPay={() => { setPaying(detail); setDetail(null) }} />}
    </>
  )
}

function ConfirmPaymentModal({ contribution: c, onClose, onDone }: { contribution: ContributionView; onClose: () => void; onDone: () => void }) {
  const { group: g } = useGroup()
  const remaining = Math.round((toNumber(c.expected_amount) - toNumber(c.paid_amount)) * 100) / 100
  const [form, setForm] = useState({ amount: remaining, paidOn: todaySP(), method: 'pix' as PaymentMethod, notes: '' })
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const { run, pending } = useAction()

  const submit = async () => {
    const v = validate(paymentSchema, form)
    if (!v.ok) { setErrors(v.errors); return }
    if (v.data.amount > remaining) { setErrors({ amount: `O valor não pode exceder o saldo em aberto (${formatCurrency(remaining)}).` }); return }
    if (v.data.paidOn > todaySP()) { setErrors({ paidOn: 'A data não pode estar no futuro.' }); return }
    if (file) { const e = validateUpload(file); if (e) { setErrors({ file: e }); return } }
    const ok = await run(async () => {
      let receiptId: string | null = null
      if (file) {
        const doc = await documentService.upload({
          groupId: g.id, file, title: `Comprovante ${c.member_name} ${formatCompetence(c.competence)}`,
          kind: 'receipt', visibility: 'admins', memberId: c.member_id, contributionId: c.id,
        })
        receiptId = doc.id
      }
      return paymentService.confirm({ contributionId: c.id, amount: v.data.amount, paidOn: v.data.paidOn, method: v.data.method, notes: v.data.notes, receiptDocumentId: receiptId })
    }, 'Pagamento confirmado e registrado na auditoria.')
    if (ok) onDone()
  }

  return (
    <Modal open onClose={onClose} title="Confirmar pagamento" description={`${c.member_name} · competência ${formatCompetence(c.competence)}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit} icon={<CheckCircle2 className="size-4" />}>Confirmar pagamento</Button></>}>
      <div className="space-y-4">
        <Notice>Confirme apenas pagamentos que você verificou. Esta ação é registrada com seu nome, data e horário.</Notice>
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Valor recebido" required value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} error={errors.amount}
            hint={`Em aberto: ${formatCurrency(remaining)}`} />
          <Input label="Data do pagamento" type="date" required max={todaySP()} value={form.paidOn} onChange={(e) => setForm({ ...form, paidOn: e.target.value })} error={errors.paidOn} />
          <Select label="Forma de pagamento" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })}>
            {Object.entries(paymentMethodLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Comprovante (opcional)</label>
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line px-3.5 text-sm text-slate-600 hover:bg-slate-50">
              <Paperclip className="size-4" /><span className="truncate">{file ? file.name : 'Anexar PDF ou imagem'}</span>
              <input type="file" className="sr-only" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            {errors.file && <p className="text-xs text-red-600">{errors.file}</p>}
          </div>
        </div>
        <Textarea label="Observações" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </div>
    </Modal>
  )
}

function ContributionDetailModal({ contribution: c, onClose, onChanged, onPay }: {
  contribution: ContributionView; onClose: () => void; onChanged: () => Promise<void>; onPay: () => void
}) {
  const { readOnly } = useGroup()
  const today = todaySP()
  const payments = useAsync(() => paymentService.list({ contributionId: c.id }), [c.id])
  const docs = useAsync(() => documentService.listByContribution(c.id), [c.id])
  const [notes, setNotes] = useState(c.notes ?? '')
  const [newAmount, setNewAmount] = useState(toNumber(c.expected_amount))
  const confirm = useConfirm()
  const { run, pending } = useAction()
  const st = contributionStatus[effectiveStatus(c.status, c.due_date, today)]
  const hasConfirmed = (payments.data ?? []).some((p) => p.status === 'confirmed')

  const reverse = async (id: string) => {
    const { confirmed, reason } = await confirm({
      title: 'Estornar pagamento', danger: true, requireReason: true, confirmLabel: 'Estornar',
      message: 'O pagamento será marcado como estornado e um lançamento de correção será criado. Nada é apagado.',
    })
    if (!confirmed) return
    const ok = await run(() => paymentService.reverse(id, reason), 'Pagamento estornado.')
    if (ok !== undefined) { await payments.reload(); await onChanged(); onClose() }
  }
  const cancel = async () => {
    const { confirmed, reason } = await confirm({
      title: 'Cancelar contribuição', danger: true, requireReason: true, confirmLabel: 'Cancelar contribuição',
      message: 'A contribuição deixará de ser cobrada. O registro e o motivo permanecem no histórico.',
    })
    if (!confirmed) return
    const ok = await run(() => contributionService.cancel(c.id, reason), 'Contribuição cancelada.')
    if (ok !== undefined) { await onChanged(); onClose() }
  }
  const changeAmount = async () => {
    const { confirmed, reason } = await confirm({
      title: 'Alterar valor previsto', requireReason: true, confirmLabel: 'Alterar',
      message: <>O valor passará de {formatCurrency(c.expected_amount)} para <strong>{formatCurrency(newAmount)}</strong>.</>,
    })
    if (!confirmed) return
    const ok = await run(() => contributionService.updateAmount(c.id, newAmount, reason), 'Valor atualizado.')
    if (ok !== undefined) { await onChanged(); onClose() }
  }
  const saveNotes = async () => {
    const ok = await run(() => contributionService.updateNotes(c.id, notes), 'Observação salva.')
    if (ok !== undefined) await onChanged()
  }

  const editable = !readOnly && c.status !== 'paid' && c.status !== 'cancelled'

  return (
    <Modal open onClose={onClose} size="lg" title={`${c.member_name} · ${formatCompetence(c.competence)}`}
      description={<span className="flex items-center gap-2">Vencimento {formatDate(c.due_date)} · <Badge tone={st.tone}>{st.label}</Badge></span>}
      footer={editable ? <Button onClick={onPay} icon={<CheckCircle2 className="size-4" />}>Confirmar pagamento</Button> : undefined}>
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div><p className="text-xs text-slate-500">Valor previsto</p><p className="tabular font-semibold">{formatCurrency(c.expected_amount)}</p></div>
          <div><p className="text-xs text-slate-500">Pago (confirmado)</p><p className="tabular font-semibold text-emerald-700">{formatCurrency(c.paid_amount)}</p></div>
          <div><p className="text-xs text-slate-500">Data do pagamento</p><p className="font-semibold">{formatDate(c.paid_at)}</p></div>
        </div>
        {c.status === 'cancelled' && <Notice tone="warning" title="Contribuição cancelada">{c.cancelled_reason} · {formatDateTime(c.cancelled_at)}</Notice>}

        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Pagamentos</h4>
          {payments.loading ? <LoadingState /> : (payments.data ?? []).length === 0 ? <p className="text-sm text-slate-500">Nenhum pagamento confirmado.</p> : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {(payments.data ?? []).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                  <div>
                    <p className="font-medium"><span className="tabular">{formatCurrency(p.amount)}</span> · {paymentMethodLabel[p.method]} · {formatDate(p.paid_on)}</p>
                    <p className="text-xs text-slate-500">Confirmado em {formatDateTime(p.confirmed_at)}{p.notes ? ` · ${p.notes}` : ''}</p>
                    {p.status === 'reversed' && <p className="text-xs text-red-600">Estornado em {formatDateTime(p.reversed_at)}: {p.reversal_reason}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={paymentStatus[p.status].tone}>{paymentStatus[p.status].label}</Badge>
                    {p.status === 'confirmed' && !readOnly && <Button size="sm" variant="ghost" onClick={() => reverse(p.id)}>Estornar</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Comprovantes</h4>
          {(docs.data ?? []).length === 0 ? <p className="text-sm text-slate-500">Nenhum comprovante anexado. Comprovantes não confirmam pagamentos automaticamente.</p> : (
            <ul className="space-y-2">{(docs.data ?? []).map((d) => <li key={d.id} className="flex items-center gap-2 text-sm"><FileText className="size-4 text-slate-400" /><DocumentLink doc={d} /> <span className="text-xs text-slate-400">{formatDateTime(d.created_at)}</span></li>)}</ul>
          )}
        </section>

        {!readOnly && (
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} />
              <Button size="sm" variant="outline" onClick={saveNotes} loading={pending}>Salvar observação</Button>
            </div>
            {editable && !hasConfirmed && (
              <div className="space-y-2">
                <MoneyInput label="Corrigir valor previsto" value={newAmount} onChange={setNewAmount} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={changeAmount} disabled={newAmount <= 0 || newAmount === toNumber(c.expected_amount)}>Alterar valor</Button>
                  <Button size="sm" variant="ghost" className="text-red-600" onClick={cancel}>Cancelar contribuição</Button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </Modal>
  )
}
