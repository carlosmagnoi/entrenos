import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { ErrorState, LoadingState } from '@/components/feedback/States'
import { useAsync } from '@/hooks/useAsync'
import { contributionService } from '@/services/contributions'
import type { MyGroup } from '@/services/groups'
import { contributionTotals, effectiveStatus } from '@/domain/finance'
import { contributionStatus, periodicityLabel } from '@/domain/labels'
import { formatCurrency, formatDate, todaySP } from '@/lib/format'
import type { ContributionView } from '@/types/database'

export function useMyContributions(groups: MyGroup[]) {
  const memberIds = groups.map((g) => g.my_member.id)
  return useAsync(async () => {
    if (memberIds.length === 0) return [] as ContributionView[]
    const rows = await contributionService.list({ groupIds: groups.map((g) => g.id) })
    return rows.filter((r) => memberIds.includes(r.member_id))
  }, [memberIds.join(',')])
}

/** Cards "Meus grupos" do participante: valor, próximo vencimento e situação. */
export function ParticipantSummary({ groups, compact }: { groups: MyGroup[]; compact?: boolean }) {
  const today = todaySP()
  const contributions = useMyContributions(groups)

  const byGroup = useMemo(() => {
    const rows = contributions.data ?? []
    return groups.map((g) => {
      const mine = rows.filter((r) => r.group_id === g.id)
      const totals = contributionTotals(mine, today)
      const next = mine.find((r) => r.status !== 'paid' && r.status !== 'cancelled' && r.due_date >= today)
      const overdue = mine.filter((r) => effectiveStatus(r.status, r.due_date, today) === 'overdue')
      return { g, totals, next, overdue }
    })
  }, [contributions.data, groups, today])

  if (contributions.loading && !contributions.data) return <LoadingState />
  if (contributions.error) return <ErrorState message={contributions.error} onRetry={contributions.reload} />

  return (
    <div className={compact ? 'grid gap-4 md:grid-cols-2' : 'grid gap-4 md:grid-cols-2 xl:grid-cols-3'}>
      {byGroup.map(({ g, totals, next, overdue }) => (
        <Link key={g.id} to={`/app/grupos/${g.id}`} className="card group block p-5 transition-shadow hover:shadow-md">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{g.name}</p>
              <p className="text-xs text-slate-500">{periodicityLabel[g.periodicity]} · {formatCurrency(g.contribution_amount)}</p>
            </div>
            <ChevronRight className="size-5 text-slate-300 group-hover:text-brand-700" />
          </div>
          <div className="mt-5 rounded-2xl bg-surface p-4">
            {overdue.length > 0 ? (
              <div className="flex items-center justify-between">
                <span className="text-sm text-red-700">{overdue.length} contribuição(ões) em atraso</span>
                <Badge tone="danger">{formatCurrency(totals.overdue)}</Badge>
              </div>
            ) : next ? (
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm text-slate-600"><CalendarClock className="size-4" />Próximo vencimento</span>
                <span className="text-right">
                  <span className="block text-sm font-semibold text-slate-900">{formatDate(next.due_date)}</span>
                  <span className="tabular block text-xs text-slate-500">{formatCurrency(Number(next.expected_amount) - Number(next.paid_amount))}</span>
                </span>
              </div>
            ) : (
              <p className="text-sm text-slate-500">{totals.total === 0 ? 'Contribuições ainda não geradas pelo administrador.' : 'Nenhuma contribuição pendente.'}</p>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone={contributionStatus.paid.tone}>{totals.paidCount} pagas</Badge>
            <Badge tone={contributionStatus.pending.tone}>{totals.pendingCount} a vencer</Badge>
            {totals.overdueCount > 0 && <Badge tone="danger">{totals.overdueCount} atrasadas</Badge>}
            {g.status === 'archived' && <Badge>Arquivado</Badge>}
          </div>
        </Link>
      ))}
    </div>
  )
}
