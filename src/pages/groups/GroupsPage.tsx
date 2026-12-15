import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderKanban, Plus, Users } from 'lucide-react'
import { PageHeader, SearchInput, Tabs } from '@/components/ui/Misc'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/States'
import { isAdminOf, useMyGroups } from '@/hooks/useMyGroups'
import { useAuth } from '@/contexts/AuthContext'
import { periodicityLabel } from '@/domain/labels'
import { formatCurrency, formatDate } from '@/lib/format'

export function GroupsPage() {
  const { user } = useAuth()
  const groups = useMyGroups()
  const [tab, setTab] = useState('admin')
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  const list = useMemo(() => {
    const base = tab === 'admin' ? groups.admin : groups.all.filter((g) => !isAdminOf(g, user?.id))
    const q = search.trim().toLowerCase()
    return base
      .filter((g) => showArchived || g.status === 'active')
      .filter((g) => !q || g.name.toLowerCase().includes(q) || (g.description ?? '').toLowerCase().includes(q))
  }, [tab, groups.admin, groups.all, search, showArchived, user?.id])

  if (groups.loading) return <LoadingState />
  if (groups.error) return <ErrorState message={groups.error} onRetry={groups.reload} />

  return (
    <>
      <PageHeader
        title="Grupos"
        description="Grupos que você administra e dos quais participa."
        actions={<Link to="/app/grupos/novo"><Button icon={<Plus className="size-4" />}>Novo grupo</Button></Link>}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'admin', label: `Administro (${groups.admin.length})` },
          { id: 'member', label: `Participo (${groups.all.length - groups.admin.length})` },
        ]}
      />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar grupo" className="sm:max-w-xs sm:flex-1" />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="size-4 accent-brand-700" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Mostrar arquivados
        </label>
      </div>
      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban className="size-6" />}
            title={search ? 'Nenhum grupo encontrado' : tab === 'admin' ? 'Você ainda não administra grupos' : 'Você ainda não participa de outros grupos'}
            description={tab === 'admin' ? 'Crie um grupo, defina as regras e convide os participantes.' : 'Ao aceitar um convite, o grupo aparecerá aqui.'}
            action={tab === 'admin' && !search ? <Link to="/app/grupos/novo"><Button icon={<Plus className="size-4" />}>Criar grupo</Button></Link> : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((g) => (
            <Link key={g.id} to={`/app/grupos/${g.id}`} className="card block p-5 transition-shadow hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-800 text-white"><Users className="size-5" /></div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {isAdminOf(g, user?.id) && <Badge tone="brand">Administrador</Badge>}
                  {g.status === 'archived' && <Badge>Arquivado</Badge>}
                </div>
              </div>
              <h3 className="mt-4 truncate font-semibold text-slate-900">{g.name}</h3>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">{g.description || 'Sem descrição.'}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Contribuição</p>
                  <p className="tabular font-medium text-slate-900">{formatCurrency(g.contribution_amount)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">{periodicityLabel[g.periodicity]}</p>
                  <p className="font-medium text-slate-900">desde {formatDate(g.start_date)}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
