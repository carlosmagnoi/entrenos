import { cn } from '@/lib/cn'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9', className)} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#0b3d2e" />
      <circle cx="25" cy="32" r="12" fill="none" stroke="#34d399" strokeWidth="5" />
      <circle cx="39" cy="32" r="12" fill="none" stroke="#ffffff" strokeWidth="5" />
    </svg>
  )
}

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cn('text-lg font-semibold tracking-tight', light ? 'text-white' : 'text-brand-900')}>
        Entre<span className={light ? 'text-emerald-300' : 'text-emerald-600'}>Nós</span>
      </span>
    </span>
  )
}
