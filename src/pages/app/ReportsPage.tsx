import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, FileBarChart, FileSpreadsheet, FileText } from 'lucide-react'
import { PageHeader } from '@/components/ui/Misc'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Select } from '@/components/ui/Field'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useToast } from '@/components/feedback/Toast'
import { useMyGroups } from '@/hooks/useMyGroups'
import { useAsync } from '@/hooks/useAsync'
import { memberService } from '@/services/members'
import { contributionService, paymentService } from '@/services/contributions'
import { contemplationService } from '@/services/contemplations'
import { transactionService } from '@/services/transactions'
import { groupService } from '@/services/groups'
import { buildReport, reportKinds, type ReportKind } from '@/domain/reports'
import { downloadBlob, exportPdf, slugify, toCsv } from '@/lib/export'
import { formatDate, formatDateTime, todaySP } from '@/lib/format'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/cn'

const DISCLAIMER = 'Relatório gerado pelo EntreNós a partir dos registros informados pelos administradores do grupo. Os valores não representam saldo bancário. O EntreNós não guarda nem movimenta recursos.'

export function ReportsPage() {
  const groups = useMyGroups()
  const [params] = useSearchParams()
  const [groupId, setGroupId] = useState(params.get('grupo') ?? '')
  const [kind, setKind] = useState<ReportKind>('summary')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [contacts, setContacts] = useState(false)
  const [exporting, setExporting] = useState(false)
  const toast = useToast()
  const today = todaySP()

  const selectedId = groupId || groups.admin[0]?.id || ''
  const group = groups.admin.find((g) => g.id === selectedId)

  const data = useAsync(async () => {
    if (!selectedId) return null
    const [members, contributions, payments, contemplations, transactions, summary] = await Promise.all([
      memberService.list(selectedId), contributionService.list({ groupIds: [selectedId] }), paymentService.list({ groupIds: [selectedId] }),
      contemplationService.list([selectedId]), transactionService.list({ groupIds: [selectedId] }), groupService.financialSummary(selectedId),
    ])
    return { members, contributions, payments, contemplations, transactions, summary }
  }, [selectedId])

  const report = useMemo(() => (data.data ? buildReport(kind, data.data, { from: from || undefined, to: to || undefined }, today, contacts) : null),
    [data.data, kind, from, to, today, contacts])
  const meta = reportKinds.find((k) => k.id === kind)!
  const periodLabel = from || to ? `${from ? formatDate(from) : 'início'} a ${to ? formatDate(to) : 'hoje'}` : 'Todo o período'
  const fileBase = `entrenos-${slugify(group?.name ?? 'grupo')}-${slugify(meta.label)}-${today}`

  const doCsv = () => {
    if (!report) return
    report.tables.forEach((t, i) => downloadBlob(toCsv(t), `${fileBase}${report.tables.length > 1 ? `-${i + 1}` : ''}.csv`, 'text/csv;charset=utf-8'))
  }
  const doPdf = async () => {
    if (!report || !group) return
    setExporting(true)
    try {
      await exportPdf({
        title: `${meta.label} — ${group.name}`, subtitle: `Período: ${periodLabel}`, generatedAt: formatDateTime(new Date().toISOString()),
        summary: report.summary, tables: report.tables, disclaimer: DISCLAIMER,
      }, `${fileBase}.pdf`)
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  if (groups.loading) return <LoadingState />
  if (groups.error) return <ErrorState message={groups.error} onRetry={groups.reload} />

  return (
    <>
      <PageHeader title="Relatórios e prestação de contas" description="Gere relatórios por grupo e período e compartilhe com os participantes." />
      {groups.admin.length === 0 ? (
        <Card><EmptyState icon={<FileBarChart className="size-6" />} title="Relatórios disponíveis para administradores" description="Crie ou administre um grupo para gerar relatórios de prestação de contas." /></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <div className="space-y-6">
            <Card>
              <CardBody className="space-y-4">
                <Select label="Grupo" value={selectedId} onChange={(e) => setGroupId(e.target.value)}>
                  {groups.admin.map((g) => <option key={g.id} value={g.id}>{g.name}{g.status === 'archived' ? ' (arquivado)' : ''}</option>)}
                </Select>
                <div className="grid grid-cols-2 gap-3">
                  <Input label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  <Input label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Tipo de relatório" />
              <CardBody className="space-y-1 pt-3">
                {reportKinds.map((k) => (
                  <button key={k.id} onClick={() => setKind(k.id)} className={cn('w-full rounded-xl px-3 py-2.5 text-left transition-colors',
                    kind === k.id ? 'bg-brand-800 text-white' : 'hover:bg-brand-50')}>
                    <p className="text-sm font-medium">{k.label}</p>
                    <p className={cn('text-xs', kind === k.id ? 'text-brand-100' : 'text-slate-500')}>{k.description}</p>
                  </button>
                ))}
              </CardBody>
            </Card>
          </div>

          <Card className="min-w-0">
            <CardHeader
              title={`${meta.label}${group ? ` — ${group.name}` : ''}`}
              description={periodLabel}
              action={
                <div className="flex gap-2">
                  <Button variant="outline" icon={<FileSpreadsheet className="size-4" />} onClick={doCsv} disabled={!report}>CSV</Button>
                  <Button icon={<Download className="size-4" />} onClick={doPdf} loading={exporting} disabled={!report}>PDF</Button>
                </div>
              }
            />
            <CardBody className="space-y-5">
              {kind === 'members' && (
                <Checkbox label="Incluir e-mail e telefone" description="Desmarcado por padrão para proteger dados pessoais ao compartilhar com o grupo." checked={contacts} onChange={setContacts} />
              )}
              {data.loading ? <LoadingState /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : report && (
                <>
                  {report.summary && (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      {report.summary.map((s) => (
                        <div key={s.label} className="rounded-2xl border border-line p-3">
                          <p className="text-xs text-slate-500">{s.label}</p>
                          <p className="tabular mt-1 font-semibold text-brand-900">{s.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {report.tables.map((t) => (
                    <div key={t.title}>
                      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900"><FileText className="size-4 text-slate-400" />{t.title}</h4>
                      {t.rows.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Nenhum registro no período.</p> : (
                        <div className="relative max-h-[32rem] overflow-auto rounded-xl border border-line">
                          <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-brand-800 text-left text-xs text-white">
                              <tr>{t.columns.map((c) => <th key={c.header} className={cn('px-3 py-2 font-medium', c.align === 'right' && 'text-right')}>{c.header}</th>)}</tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                              {t.rows.map((r, i) => (
                                <tr key={i} className="even:bg-slate-50/60">
                                  {r.map((v, j) => <td key={j} className={cn('px-3 py-2', t.columns[j]?.align === 'right' && 'tabular text-right')}>{v}</td>)}
                                </tr>
                              ))}
                            </tbody>
                            {t.totals && (
                              <tfoot className="bg-brand-50 font-semibold text-brand-900">
                                <tr>{t.totals.map((v, j) => <td key={j} className={cn('px-3 py-2', t.columns[j]?.align === 'right' && 'tabular text-right')}>{v}</td>)}</tr>
                              </tfoot>
                            )}
                          </table>
                        </div>
                      )}
                    </div>
                  ))}
                  <Notice>{DISCLAIMER}</Notice>
                </>
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </>
  )
}
