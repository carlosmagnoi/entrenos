import { Modal } from '@/components/ui/Modal'
import { auditActionLabel, entityTypeLabel } from '@/domain/labels'
import { formatDateTime } from '@/lib/format'
import type { AuditLog } from '@/types/database'

const HIDDEN = new Set(['id', 'created_at', 'updated_at'])

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

/** Diferença campo a campo entre valores anteriores e posteriores. */
export function auditDiff(log: AuditLog): Array<{ field: string; before: string; after: string }> {
  const keys = new Set([...Object.keys(log.old_data ?? {}), ...Object.keys(log.new_data ?? {})])
  const out: Array<{ field: string; before: string; after: string }> = []
  for (const k of keys) {
    if (HIDDEN.has(k)) continue
    const a = log.old_data?.[k]
    const b = log.new_data?.[k]
    if (log.old_data && JSON.stringify(a) === JSON.stringify(b)) continue
    out.push({ field: k, before: show(a), after: show(b) })
  }
  return out
}

export function AuditDetailModal({ log, actorName, onClose }: { log: AuditLog; actorName?: string; onClose: () => void }) {
  const diff = auditDiff(log)
  return (
    <Modal open onClose={onClose} size="lg" title={auditActionLabel(log.action)}
      description={`${entityTypeLabel[log.entity_type] ?? log.entity_type} · ${formatDateTime(log.created_at)} · ${log.actor_id ? actorName ?? 'Usuário' : 'Sistema'}`}>
      <div className="space-y-4 text-sm">
        {log.reason && <p className="rounded-xl bg-slate-50 p-3"><span className="font-medium">Motivo:</span> {log.reason}</p>}
        <div className="relative overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Campo</th><th className="px-3 py-2">Antes</th><th className="px-3 py-2">Depois</th></tr></thead>
            <tbody className="divide-y divide-line">
              {diff.map((d) => (
                <tr key={d.field}>
                  <td className="px-3 py-2 font-mono text-slate-600">{d.field}</td>
                  <td className="max-w-[14rem] break-words px-3 py-2 text-red-700">{d.before}</td>
                  <td className="max-w-[14rem] break-words px-3 py-2 text-emerald-700">{d.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400">Registro #{log.id} · identificador afetado {log.entity_id ?? '—'}</p>
      </div>
    </Modal>
  )
}
