import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { FilterBar } from '@/components/ui/Misc'
import { Input, Select } from '@/components/ui/Field'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/States'
import { useAsync } from '@/hooks/useAsync'
import { auditService } from '@/services/audit'
import { profileNames } from '@/services/profile'
import { auditActionLabel, entityTypeLabel } from '@/domain/labels'
import { formatDateTime } from '@/lib/format'
import type { AuditLog } from '@/types/database'
import { AuditDetailModal } from '@/pages/app/AuditDetail'
import { useGroup } from '../GroupContext'

export function AuditTab() {
  const { group: g } = useGroup()
  const [entity, setEntity] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [selected, setSelected] = useState<AuditLog | null>(null)
  const data = useAsync(async () => {
    const logs = await auditService.list({ groupId: g.id, entityType: entity || undefined, from: from || undefined, to: to || undefined, limit: 1000 })
    const names = await profileNames(logs.map((l) => l.actor_id ?? ''))
    return { logs, names }
  }, [g.id, entity, from, to])

  return (
    <Card>
      <FilterBar>
        <Select label="Registro" value={entity} onChange={(e) => setEntity(e.target.value)} wrapperClassName="sm:w-52">
          <option value="">Todos</option>
          {['groups', 'group_members', 'group_invitations', 'group_rules', 'contributions', 'payments', 'contemplations', 'transactions', 'documents']
            .map((k) => <option key={k} value={k}>{entityTypeLabel[k]}</option>)}
        </Select>
        <Input label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} wrapperClassName="sm:w-40" />
        <Input label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} wrapperClassName="sm:w-40" />
      </FilterBar>
      {data.loading && !data.data ? <LoadingState /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : (
        <DataTable
          rows={data.data?.logs ?? []}
          rowKey={(l) => String(l.id)}
          pageSize={20}
          onRowClick={setSelected}
          empty={<EmptyState title="Nenhum registro de auditoria" />}
          columns={[
            { key: 'w', header: 'Data e hora', cell: (l) => <span className="tabular whitespace-nowrap">{formatDateTime(l.created_at)}</span> },
            { key: 'a', header: 'Operação', cell: (l) => <span className="font-medium text-slate-900">{auditActionLabel(l.action)}</span> },
            { key: 'e', header: 'Registro', cell: (l) => <Badge>{entityTypeLabel[l.entity_type] ?? l.entity_type}</Badge>, hideOnMobile: true },
            { key: 'u', header: 'Responsável', cell: (l) => (l.actor_id ? data.data?.names[l.actor_id] ?? 'Usuário' : 'Sistema'), hideOnMobile: true },
            { key: 'r', header: 'Motivo', cell: (l) => <span className="line-clamp-1 max-w-xs text-slate-500">{l.reason ?? '—'}</span>, hideOnMobile: true },
          ]}
        />
      )}
      {selected && <AuditDetailModal log={selected} actorName={selected.actor_id ? data.data?.names[selected.actor_id] : undefined} onClose={() => setSelected(null)} />}
    </Card>
  )
}
