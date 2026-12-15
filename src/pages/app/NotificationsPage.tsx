import { Link } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { PageHeader } from '@/components/ui/Misc'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { notificationService } from '@/services/notifications'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/cn'

export function NotificationsPage() {
  const list = useAsync(() => notificationService.list(), [])
  const { run, pending } = useAction()
  const unread = (list.data ?? []).filter((n) => !n.read_at)

  const markAll = async () => {
    const ok = await run(() => notificationService.markRead(), 'Notificações marcadas como lidas.')
    if (ok !== undefined) await list.reload()
  }
  const markOne = async (id: string) => {
    await notificationService.markRead([id]).catch(() => undefined)
    void list.reload()
  }

  return (
    <>
      <PageHeader title="Notificações" description="Pagamentos confirmados, contemplações, regras e convites."
        actions={unread.length > 0 && <Button variant="outline" icon={<CheckCheck className="size-4" />} loading={pending} onClick={markAll}>Marcar todas como lidas</Button>} />
      <div className="mb-4"><Notice>Por enquanto as notificações aparecem apenas aqui no painel. Envio por e-mail e WhatsApp será disponibilizado futuramente.</Notice></div>
      <Card>
        {list.loading ? <LoadingState /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : (list.data ?? []).length === 0 ? (
          <EmptyState icon={<Bell className="size-6" />} title="Nenhuma notificação" description="Você será avisado aqui sobre movimentações dos seus grupos." />
        ) : (
          <ul className="divide-y divide-line">
            {list.data!.map((n) => (
              <li key={n.id} className={cn('flex gap-4 px-5 py-4', !n.read_at && 'bg-brand-50/50')}>
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-emerald-500')} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>}
                  <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.created_at)}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {n.link && n.link.startsWith('/') && <Link to={n.link} onClick={() => !n.read_at && markOne(n.id)} className="text-sm font-medium text-brand-700 hover:text-brand-900">Ver</Link>}
                  {!n.read_at && <button onClick={() => markOne(n.id)} className="text-xs text-slate-500 hover:text-slate-700">Marcar como lida</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
