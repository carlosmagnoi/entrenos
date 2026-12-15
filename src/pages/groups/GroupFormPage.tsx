import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { PageHeader } from '@/components/ui/Misc'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { Button } from '@/components/ui/Button'
import { ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useAuth } from '@/contexts/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { groupService, type GroupInput } from '@/services/groups'
import { profileService } from '@/services/profile'
import { groupSchema, validate, type FieldErrors } from '@/validations/schemas'
import { contemplationMethodLabel, periodicityLabel } from '@/domain/labels'
import { buildSchedule, usesDueDay } from '@/domain/schedule'
import { formatCurrency, formatDate, todaySP } from '@/lib/format'
import type { ContemplationMethod, Periodicity } from '@/types/database'
import { toNumber } from '@/types/database'

const empty = (): GroupInput => ({
  name: '', description: '', max_participants: 10, contribution_amount: 0, periodicity: 'monthly', due_day: 10,
  start_date: todaySP().slice(0, 8) + '01', duration_periods: 10, contemplation_method: 'predefined_order',
  contemplation_notes: '', show_financial_summary: true, show_payment_board: false,
})

export function GroupFormPage() {
  const { id } = useParams()
  const editing = Boolean(id)
  const { user } = useAuth()
  const navigate = useNavigate()
  const { run, pending } = useAction()
  const [form, setForm] = useState<GroupInput>(empty)
  const [errors, setErrors] = useState<FieldErrors>({})

  const existing = useAsync(() => (id ? groupService.get(id) : Promise.resolve(null)), [id])
  const limits = useAsync(() => (editing ? Promise.resolve(null) : profileService.limits()), [editing])

  useEffect(() => {
    const g = existing.data
    if (g) setForm({
      name: g.name, description: g.description ?? '', max_participants: g.max_participants,
      contribution_amount: toNumber(g.contribution_amount), periodicity: g.periodicity, due_day: g.due_day,
      start_date: g.start_date, duration_periods: g.duration_periods, contemplation_method: g.contemplation_method,
      contemplation_notes: g.contemplation_notes ?? '', show_financial_summary: g.show_financial_summary,
      show_payment_board: g.show_payment_board,
    })
  }, [existing.data])

  const set = <K extends keyof GroupInput>(k: K, v: GroupInput[K]) => setForm((f) => ({ ...f, [k]: v }))

  const preview = useMemo(() => {
    if (!form.start_date || !form.duration_periods || form.duration_periods < 1 || form.duration_periods > 240) return []
    return buildSchedule(form.start_date, form.periodicity, form.due_day || 1, form.duration_periods)
  }, [form.start_date, form.periodicity, form.due_day, form.duration_periods])

  const amount = toNumber(form.contribution_amount)
  const limitReached = !editing && limits.data && limits.data.max_groups !== null && limits.data.used_groups >= limits.data.max_groups

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const v = validate(groupSchema, { ...form, contribution_amount: amount })
    if (!v.ok) { setErrors(v.errors); window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    setErrors({})
    const payload = { ...v.data, description: v.data.description || null, contemplation_notes: v.data.contemplation_notes || null }
    const saved = await run(
      () => (id ? groupService.update(id, payload) : groupService.create(user!.id, payload)),
      id ? 'Grupo atualizado.' : 'Grupo criado! Agora cadastre os participantes.',
    )
    if (saved) navigate(`/app/grupos/${saved.id}${id ? '' : '?aba=participantes'}`)
  }

  if (existing.loading) return <LoadingState />
  if (existing.error) return <ErrorState message={existing.error} onRetry={existing.reload} />

  return (
    <>
      <PageHeader
        back={<Link to={id ? `/app/grupos/${id}` : '/app/grupos'} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-800"><ArrowLeft className="size-4" />Voltar</Link>}
        title={editing ? 'Editar grupo' : 'Novo grupo'}
        description={editing ? 'Alterações ficam registradas no histórico de auditoria.' : 'Defina as regras básicas. Você poderá ajustá-las depois.'}
      />
      {limitReached && (
        <div className="mb-6"><Notice tone="warning" title="Limite do plano atingido">
          Seu plano {limits.data!.plan_name} permite {limits.data!.max_groups} grupo(s) ativo(s). Arquive um grupo ou altere o plano para criar outro.
        </Notice></div>
      )}
      {editing && (
        <div className="mb-6"><Notice title="Contribuições já geradas não mudam automaticamente">
          Alterar valor, periodicidade ou datas afeta apenas contribuições geradas a partir de agora. Para ajustar uma contribuição existente, use a aba Contribuições.
        </Notice></div>
      )}
      <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1.4fr_1fr]" noValidate>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Identificação" />
            <CardBody className="space-y-4">
              <Input label="Nome do grupo" required value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} maxLength={80} />
              <Textarea label="Descrição" value={form.description ?? ''} onChange={(e) => set('description', e.target.value)} error={errors.description} maxLength={1000} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Contribuições" description="Valores e calendário das obrigações." />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <MoneyInput label="Valor da contribuição" required value={amount} onChange={(v) => set('contribution_amount', v)} error={errors.contribution_amount} />
              <Input label="Quantidade de participantes" type="number" min={2} max={1000} required value={form.max_participants || ''}
                onChange={(e) => set('max_participants', Number(e.target.value))} error={errors.max_participants} />
              <Select label="Periodicidade" value={form.periodicity} onChange={(e) => set('periodicity', e.target.value as Periodicity)}>
                {Object.entries(periodicityLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Input label={usesDueDay(form.periodicity) ? 'Data de início' : 'Data do primeiro vencimento'} type="date" required value={form.start_date}
                onChange={(e) => set('start_date', e.target.value)} error={errors.start_date} />
              {usesDueDay(form.periodicity) && (
                <Input label="Dia do vencimento" type="number" min={1} max={31} required value={form.due_day || ''}
                  onChange={(e) => set('due_day', Number(e.target.value))} error={errors.due_day} hint="Em meses mais curtos, vence no último dia." />
              )}
              <Input label="Duração prevista (nº de períodos)" type="number" min={1} max={240} required value={form.duration_periods || ''}
                onChange={(e) => set('duration_periods', Number(e.target.value))} error={errors.duration_periods} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Contemplação" description="Como o grupo definiu que as contemplações acontecem." />
            <CardBody className="space-y-4">
              <Select label="Modalidade prevista nas regras" value={form.contemplation_method}
                onChange={(e) => set('contemplation_method', e.target.value as ContemplationMethod)}>
                {Object.entries(contemplationMethodLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Textarea label="Detalhes da modalidade" value={form.contemplation_notes ?? ''} onChange={(e) => set('contemplation_notes', e.target.value)}
                placeholder="Ex.: a ordem foi definida em reunião no dia 05/10, conforme ata." maxLength={2000} />
              <Notice>A plataforma apenas registra contemplações conforme as regras do grupo. Ela não realiza sorteios nem garante contemplações.</Notice>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Transparência" description="O que os participantes podem ver." />
            <CardBody className="space-y-3">
              <Checkbox label="Mostrar resumo financeiro agregado" description="Totais esperados, confirmados, pendentes e saldo calculado do grupo."
                checked={form.show_financial_summary} onChange={(v) => set('show_financial_summary', v)} />
              <Checkbox label="Mostrar quadro de pagamentos" description="Situação (pago/pendente/atrasado) de cada participante por competência, sem valores ou contatos."
                checked={form.show_payment_board} onChange={(v) => set('show_payment_board', v)} />
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader title="Resumo" />
            <CardBody className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Por participante / período</span><span className="tabular font-medium">{formatCurrency(amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Arrecadação prevista / período</span><span className="tabular font-medium">{formatCurrency(amount * (form.max_participants || 0))}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Total previsto no ciclo</span><span className="tabular font-semibold text-brand-900">{formatCurrency(amount * (form.max_participants || 0) * (form.duration_periods || 0))}</span></div>
              <p className="pt-1 text-xs text-slate-500">Estimativa considerando todas as vagas preenchidas.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Calendário previsto" description={`${preview.length} vencimento(s)`} />
            <CardBody className="max-h-72 overflow-y-auto pt-3">
              <ul className="divide-y divide-line text-sm">
                {preview.slice(0, 60).map((p) => (
                  <li key={p.period} className="flex justify-between py-2"><span className="text-slate-500">{p.period}º período</span><span className="tabular">{formatDate(p.dueDate)}</span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" loading={pending} disabled={Boolean(limitReached)}>{editing ? 'Salvar alterações' : 'Criar grupo'}</Button>
            <Link to={id ? `/app/grupos/${id}` : '/app/grupos'}><Button variant="ghost" fullWidth>Cancelar</Button></Link>
          </div>
        </div>
      </form>
    </>
  )
}
