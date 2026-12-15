import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Plus, Undo2 } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { FilterBar } from '@/components/ui/Misc'
import { Input, Select } from '@/components/ui/Field'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useConfirm } from '@/components/feedback/ConfirmDialog'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { groupService } from '@/services/groups'
import { transactionService, type ManualTransactionInput } from '@/services/transactions'
import { contemplationService } from '@/services/contemplations'
import { transactionTypeLabel } from '@/domain/labels'
import { ledgerBalance } from '@/domain/finance'
import { formatCurrency, formatDate, formatDateTime, todaySP } from '@/lib/format'
import { transactionSchema, validate, type FieldErrors } from '@/validations/schemas'
import type { Transaction, TransactionType } from '@/types/database'
import { useGroup } from '../GroupContext'
import { FinancialSummaryCards } from './FinancialSummaryCards'

export function FinanceTab() {
  const { group: g, directory, memberName, readOnly } = useGroup()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [type, setType] = useState<TransactionType | ''>('')
  const [member, setMember] = useState('')
  const [creating, setCreating] = useState(false)
  const summary = useAsync(() => groupService.financialSummary(g.id), [g.id])
  const tx = useAsync(() => transactionService.list({ groupIds: [g.id], from: from || undefined, to: to || undefined, type, memberId: member || undefined }), [g.id, from, to, type, member])
  const confirm = useConfirm()
  const { run } = useAction()

  const reversedIds = useMemo(() => new Set((tx.data ?? []).filter((t) => t.reverses_id).map((t) => t.reverses_id)), [tx.data])
  const filteredBalance = ledgerBalance(tx.data ?? [])

  const reload = async () => { await Promise.all([summary.reload(), tx.reload()]) }

  const reverse = async (t: Transaction) => {
    const { confirmed, reason } = await confirm({
      title: 'Estornar movimentação', danger: true, requireReason: true, confirmLabel: 'Estornar',
      message: <>Será criado um lançamento de estorno de <strong>{formatCurrency(t.amount)}</strong>. O lançamento original permanece no histórico.</>,
    })
    if (!confirmed) return
    const ok = await run(() => transactionService.reverse(t.id, reason), 'Movimentação estornada.')
    if (ok !== undefined) await reload()
  }

  return (
    <div className="space-y-6">
      {summary.loading ? <LoadingState /> : summary.error ? <ErrorState message={summary.error} onRetry={summary.reload} /> : summary.data && <FinancialSummaryCards summary={summary.data} detailed />}
      <Card>
        <CardHeader title="Movimentações registradas" description="Lançamentos imutáveis. Correções são feitas por estorno."
          action={!readOnly && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Registrar movimentação</Button>} />
        <FilterBar>
          <Input label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} wrapperClassName="sm:w-40" />
          <Input label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} wrapperClassName="sm:w-40" />
          <Select label="Tipo" value={type} onChange={(e) => setType(e.target.value as TransactionType | '')} wrapperClassName="sm:w-56">
            <option value="">Todos os tipos</option>
            {Object.entries(transactionTypeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select label="Participante" value={member} onChange={(e) => setMember(e.target.value)} wrapperClassName="sm:w-52">
            <option value="">Todos</option>
            {directory.map((d) => <option key={d.member_id} value={d.member_id}>{d.display_name}</option>)}
          </Select>
        </FilterBar>
        {tx.loading && !tx.data ? <LoadingState /> : tx.error ? <ErrorState message={tx.error} onRetry={tx.reload} /> : (
          <DataTable
            rows={tx.data ?? []}
            rowKey={(t) => t.id}
            pageSize={15}
            empty={<EmptyState title="Nenhuma movimentação encontrada" description="Pagamentos confirmados, despesas, valores destinados e ajustes aparecem aqui." />}
            columns={[
              { key: 'd', header: 'Data', cell: (t) => formatDate(t.occurred_on) },
              { key: 't', header: 'Tipo', cell: (t) => (
                <span className="flex items-center gap-2">
                  {t.direction === 'in' ? <ArrowDownLeft className="size-4 text-emerald-600" /> : <ArrowUpRight className="size-4 text-red-500" />}
                  {transactionTypeLabel[t.type]}
                </span>
              ) },
              { key: 'desc', header: 'Descrição', cell: (t) => (
                <div className="max-w-xs">
                  <p className="truncate">{t.description}</p>
                  <p className="text-xs text-slate-400">Lançado em {formatDateTime(t.created_at)}</p>
                </div>
              ), hideOnMobile: true },
              { key: 'm', header: 'Participante', cell: (t) => (t.member_id ? memberName(t.member_id) : '—'), hideOnMobile: true },
              { key: 'v', header: 'Valor', align: 'right', cell: (t) => (
                <span className={t.direction === 'in' ? 'text-emerald-700' : 'text-red-600'}>{t.direction === 'in' ? '+' : '−'} {formatCurrency(t.amount)}</span>
              ) },
              { key: 'a', header: <span className="sr-only">Ações</span>, align: 'right', cell: (t) =>
                reversedIds.has(t.id) ? <Badge>Estornada</Badge>
                  : !readOnly && t.type !== 'reversal' && t.type !== 'contribution'
                    ? <Button size="sm" variant="ghost" icon={<Undo2 className="size-4" />} onClick={() => reverse(t)}>Estornar</Button> : null },
            ]}
            footer={(tx.data ?? []).length > 0 ? (
              <tfoot><tr className="border-t border-line bg-slate-50 text-sm font-semibold">
                <td className="px-5 py-3" colSpan={2}>Saldo dos registros filtrados</td>
                <td className="hidden md:table-cell" colSpan={2} />
                <td className="tabular px-4 py-3 text-right">{formatCurrency(filteredBalance)}</td>
                <td />
              </tr></tfoot>
            ) : undefined}
          />
        )}
      </Card>
      {creating && <TransactionModal onClose={() => setCreating(false)} onSaved={async () => { setCreating(false); await reload() }} />}
    </div>
  )
}

function TransactionModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { group: g, directory, memberName } = useGroup()
  const contemplations = useAsync(() => contemplationService.list([g.id]), [g.id])
  const [form, setForm] = useState({
    type: 'expense' as ManualTransactionInput['type'], amount: 0, occurredOn: todaySP(), description: '',
    contemplationId: null as string | null, memberId: '' as string,
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const { run, pending } = useAction()

  const submit = async () => {
    const v = validate(transactionSchema, form)
    if (!v.ok) { setErrors(v.errors); return }
    const ok = await run(() => transactionService.register({
      groupId: g.id, type: v.data.type, amount: v.data.amount, occurredOn: v.data.occurredOn, description: v.data.description,
      contemplationId: v.data.type === 'payout' ? v.data.contemplationId : null, memberId: form.memberId || null,
    }), 'Movimentação registrada.')
    if (ok) onSaved()
  }

  const eligible = (contemplations.data ?? []).filter((c) => c.status === 'contemplated')

  return (
    <Modal open onClose={onClose} title="Registrar movimentação"
      description="Somente registro. Nenhum valor é movimentado pela plataforma."
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit}>Registrar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select wrapperClassName="sm:col-span-2" label="Tipo" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ManualTransactionInput['type'] })}>
          <option value="expense">Despesa</option>
          <option value="payout">Valor destinado a contemplado</option>
          <option value="adjustment_in">Ajuste de entrada</option>
          <option value="adjustment_out">Ajuste de saída</option>
        </Select>
        {form.type === 'payout' ? (
          <Select wrapperClassName="sm:col-span-2" label="Contemplação" required value={form.contemplationId ?? ''} error={errors.contemplationId}
            onChange={(e) => setForm({ ...form, contemplationId: e.target.value || null })}
            hint={eligible.length === 0 ? 'Nenhuma contemplação com situação “Contemplado” disponível.' : undefined}>
            <option value="">Selecione</option>
            {eligible.map((c) => <option key={c.id} value={c.id}>{memberName(c.member_id)} · {formatDate(c.contemplated_on)} · {formatCurrency(c.expected_amount)}</option>)}
          </Select>
        ) : (
          <Select wrapperClassName="sm:col-span-2" label="Participante relacionado (opcional)" value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value })}>
            <option value="">Nenhum</option>
            {directory.map((d) => <option key={d.member_id} value={d.member_id}>{d.display_name}</option>)}
          </Select>
        )}
        <MoneyInput label="Valor" required value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} error={errors.amount} />
        <Input label="Data" type="date" required max={todaySP()} value={form.occurredOn} onChange={(e) => setForm({ ...form, occurredOn: e.target.value })} error={errors.occurredOn} />
        <Input wrapperClassName="sm:col-span-2" label="Descrição" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} maxLength={300} />
        <div className="sm:col-span-2"><Notice>Lançamentos não podem ser editados ou apagados. Em caso de erro, use o estorno.</Notice></div>
      </div>
    </Modal>
  )
}
