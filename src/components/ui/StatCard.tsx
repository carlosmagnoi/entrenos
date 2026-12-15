import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { Tone } from '@/domain/labels'

const toneIcon: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-600',
  success: 'bg-emerald-50 text-emerald-600',
  warning: 'bg-amber-50 text-amber-600',
  danger: 'bg-red-50 text-red-600',
  info: 'bg-sky-50 text-sky-600',
  brand: 'bg-brand-50 text-brand-700',
}

export function StatCard({ label, value, hint, icon, tone = 'brand', className }: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: Tone; className?: string
}) {
  return (
    <div className={cn('card flex items-start gap-4 p-5', className)}>
      {icon && <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl', toneIcon[tone])}>{icon}</div>}
      <div className="min-w-0">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="tabular mt-1 truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  )
}
