import { useMemo, useState } from 'react'
import { Paperclip } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { StatCard } from '@/components/ui/StatCard'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { contributionService } from '@/services/contributions'
import { groupService } from '@/services/groups'
import { documentService, validateUpload } from '@/services/documents'
import { contributionTotals, effectiveStatus } from '@/domain/finance'
import { contributionStatus } from '@/domain/labels'
import { formatCompetence, formatCurrency, formatDate, todaySP } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { ContributionView, EffectiveStatus } from '@/types/database'
import { useGroup } from '../GroupContext'
import { FinancialSummaryCards } from './FinancialSummaryCards'

export function ParticipantOverviewTab() {
  const { group: g, me, readOnly } = useGroup()
  const today = todaySP()
  const rows = useAsync(() => (me ? contributionService.list({ memberId: me.id }) : Promise.resolve([])), [me?.id])
  const summary = useAsync(() => (g.show_financial_summary ? groupService.financialSummary(g.id) : Promise.resolve(null)), [g.id, g.show_financial_summary])
  const [uploadFor, setUploadFor] = useState<ContributionView | null>(null)
  const totals = contributionTotals(rows.data ?? [], today)
  const next = (rows.data ?? []).find((r) => r.status !== 'paid' && r.status !== 'cancelled' && r.due_date >= today)

  if (!me) return <Notice tone="warning">Você não está vinculado como participante deste grupo.</Notice>

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Valor da contribuição" value={formatCurrency(g.contribution_amount)} />
        <StatCard label="Próximo vencimento" value={next ? formatDate(next.due_date) : '—'} hint={next ? formatCurrency(Number(next.expected_amount) - Number(next.paid_amount)) : 'Nada pendente'} tone="info" />
        <StatCard label="Pago (confirmado)" value={formatCurrency(totals.confirmed)} hint={`${totals.paidCount} contribuições`} tone="success" />
        <StatCard label="Em atraso" value={formatCurrency(totals.overdue)} hint={`${totals.overdueCount} contribuições`} tone={totals.overdueCount ? 'danger' : 'neutral'} />
      </div>
      <Card>
        <CardHeader title="Minhas contribuições" description="Somente o administrador pode confirmar pagamentos. Você pode anexar comprovantes." />
        {rows.loading ? <LoadingState /> : rows.error ? <ErrorState message={rows.error} onRetry={rows.reload} /> : (
          <DataTable
            rows={rows.data ?? []}
            rowKey={(r) => r.id}
            pageSize={12}
            empty={<EmptyState title="Contribuições ainda não geradas" description="O administrador ainda não gerou o calendário deste grupo." />}
            columns={[
              { key: 'c', header: 'Competência', cell: (r) => formatCompetence(r.competence) },
              { key: 'd', header: 'Vencimento', cell: (r) => formatDate(r.due_date), hideOnMobile: true },
              { key: 'v', header: 'Valor', align: 'right', cell: (r) => formatCurrency(r.expected_amount) },
              { key: 'p', header: 'Pago em', cell: (r) => formatDate(r.paid_at), hideOnMobile: true },
              { key: 's', header: 'Situação', cell: (r) => { const s = contributionStatus[effectiveStatus(r.status, r.due_date, today)]; return <Badge tone={s.tone}>{s.label}</Badge> } },
              { key: 'a', header: <span className="sr-only">Ações</span>, align: 'right', cell: (r) => !readOnly && r.status !== 'paid' && r.status !== 'cancelled'
                ? <Button size="sm" variant="ghost" icon={<Paperclip className="size-4" />} onClick={() => setUploadFor(r)}>Comprovante</Button> : null },
            ]}
          />
        )}
      </Card>
      {g.show_financial_summary && summary.data && (
        <div>
          <h3 className="mb-3 text-base font-semibold text-slate-900">Transparência do grupo</h3>
          <FinancialSummaryCards summary={summary.data} />
        </div>
      )}
      {uploadFor && <ReceiptUploadModal contribution={uploadFor} onClose={() => setUploadFor(null)} />}
    </div>
  )
}

function ReceiptUploadModal({ contribution: c, onClose }: { contribution: ContributionView; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string>()
  const { run, pending } = useAction()
  const submit = async () => {
    if (!file) { setError('Selecione o arquivo.'); return }
    const invalid = validateUpload(file)
    if (invalid) { setError(invalid); return }
    const ok = await run(() => documentService.upload({
      groupId: c.group_id, file, title: `Comprovante ${formatCompetence(c.competence)}`, kind: 'receipt', visibility: 'admins',
      memberId: c.member_id, contributionId: c.id,
    }), 'Comprovante enviado ao administrador.')
    if (ok) onClose()
  }
  return (
    <Modal open onClose={onClose} title="Enviar comprovante" description={`Competência ${formatCompetence(c.competence)}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit}>Enviar</Button></>}>
      <div className="space-y-4">
        <Notice>O envio do comprovante não confirma o pagamento. O administrador verificará e fará a confirmação.</Notice>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line p-6 text-center text-sm text-slate-600 hover:bg-slate-50">
          <Paperclip className="size-6 text-slate-400" />
          <span>{file ? file.name : 'Selecionar PDF ou imagem (até 10 MB)'}</span>
          <input type="file" className="sr-only" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(undefined) }} />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  )
}

const cellTone: Record<EffectiveStatus, string> = {
  paid: 'bg-emerald-500', pending: 'bg-amber-300', overdue: 'bg-red-500', cancelled: 'bg-slate-200',
}

export function PaymentBoardTab() {
  const { group: g } = useGroup()
  const board = useAsync(() => groupService.paymentBoard(g.id), [g.id])
  const { members, periods, map } = useMemo(() => {
    const rows = board.data ?? []
    const members = [...new Map(rows.map((r) => [r.member_id, r.display_name])).entries()]
    const periods = [...new Map(rows.map((r) => [r.period_number, r.competence])).entries()].sort((a, b) => a[0] - b[0])
    const map = new Map(rows.map((r) => [`${r.member_id}:${r.period_number}`, r.effective_status]))
    return { members, periods, map }
  }, [board.data])

  if (board.loading) return <LoadingState />
  if (board.error) return <ErrorState message={board.error} onRetry={board.reload} />
  if (members.length === 0) return <Card><EmptyState title="Quadro ainda vazio" /></Card>

  return (
    <Card>
      <CardHeader title="Quadro de pagamentos" description="Situação de cada participante por competência, autorizada pelo grupo." />
      <div className="flex flex-wrap gap-4 px-5 pt-4 text-xs text-slate-600">
        {(['paid', 'pending', 'overdue', 'cancelled'] as EffectiveStatus[]).map((s) => (
          <span key={s} className="flex items-center gap-1.5"><span className={cn('size-3 rounded', cellTone[s])} />{contributionStatus[s].label}</span>
        ))}
      </div>
      <div className="relative overflow-x-auto p-5">
        <table className="text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white pr-4 text-left font-medium text-slate-500">Participante</th>
              {periods.map(([p, comp]) => <th key={p} className="px-1 pb-2 font-medium text-slate-500" title={formatCompetence(comp)}>{formatCompetence(comp).slice(0, 5)}</th>)}
            </tr>
          </thead>
          <tbody>
            {members.map(([id, name]) => (
              <tr key={id}>
                <td className="sticky left-0 whitespace-nowrap bg-white py-1 pr-4 text-sm text-slate-700">{name}</td>
                {periods.map(([p, comp]) => {
                  const s = map.get(`${id}:${p}`)
                  return <td key={p} className="px-1 py-1"><span className={cn('block size-5 rounded', s ? cellTone[s] : 'bg-slate-50')} title={s ? `${formatCompetence(comp)}: ${contributionStatus[s].label}` : 'Sem obrigação'} /></td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
