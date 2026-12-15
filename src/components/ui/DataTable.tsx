import { useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { APP } from '@/config/app'
import { EmptyState } from '@/components/feedback/States'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  className?: string
  /** Oculta em telas pequenas */
  hideOnMobile?: boolean
  align?: 'left' | 'right' | 'center'
}

export function DataTable<T>({
  rows, columns, rowKey, pageSize = APP.pageSize, empty, onRowClick, footer, className,
}: {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  pageSize?: number
  empty?: ReactNode
  onRowClick?: (row: T) => void
  footer?: ReactNode
  className?: string
}) {
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages)
  const slice = useMemo(() => rows.slice((current - 1) * pageSize, current * pageSize), [rows, current, pageSize])

  if (rows.length === 0) {
    return <>{empty ?? <EmptyState title="Nenhum registro encontrado" />}</>
  }

  return (
    <div className={className}>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-slate-500">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('px-4 py-3 font-medium first:pl-5 last:pr-5', c.hideOnMobile && 'hidden md:table-cell',
                  c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {slice.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn('transition-colors', onRowClick && 'cursor-pointer hover:bg-slate-50')}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 align-middle first:pl-5 last:pr-5', c.hideOnMobile && 'hidden md:table-cell',
                    c.align === 'right' && 'text-right tabular', c.align === 'center' && 'text-center', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer}
        </table>
      </div>
      {pages > 1 && (
        <Pagination page={current} pages={pages} total={rows.length} pageSize={pageSize} onChange={setPage} />
      )}
    </div>
  )
}

export function Pagination({ page, pages, total, pageSize, onChange }: {
  page: number; pages: number; total: number; pageSize: number; onChange: (p: number) => void
}) {
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-slate-500">
      <span className="tabular">{from}–{to} de {total}</span>
      <div className="flex items-center gap-1">
        <button className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Página anterior">
          <ChevronLeft className="size-4" />
        </button>
        <span className="tabular px-2">{page} / {pages}</span>
        <button className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-40" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Próxima página">
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}
