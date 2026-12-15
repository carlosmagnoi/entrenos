import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

const control =
  'w-full rounded-xl border border-line bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10 disabled:bg-slate-50 disabled:text-slate-500'

interface FieldWrapperProps {
  label?: ReactNode
  hint?: ReactNode
  error?: string
  required?: boolean
  id: string
  children: ReactNode
  className?: string
}

export function FieldWrapper({ label, hint, error, required, id, children, className }: FieldWrapperProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          {label} {required && <span className="text-red-500" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-red-600" role="alert">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  )
}

type BaseProps = { label?: ReactNode; hint?: ReactNode; error?: string; wrapperClassName?: string }

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & BaseProps & { leading?: ReactNode }>(
  function Input({ label, hint, error, wrapperClassName, className, id, required, leading, ...props }, ref) {
    const autoId = useId()
    const fieldId = id ?? autoId
    return (
      <FieldWrapper label={label} hint={hint} error={error} required={required} id={fieldId} className={wrapperClassName}>
        <div className="relative">
          {leading && <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-slate-500">{leading}</span>}
          <input
            ref={ref}
            id={fieldId}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
            className={cn(control, 'h-11', leading ? 'pl-10' : '', error && 'border-red-400 focus:border-red-500 focus:ring-red-500/10', className)}
            {...props}
          />
        </div>
      </FieldWrapper>
    )
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & BaseProps>(
  function Select({ label, hint, error, wrapperClassName, className, id, required, children, ...props }, ref) {
    const autoId = useId()
    const fieldId = id ?? autoId
    return (
      <FieldWrapper label={label} hint={hint} error={error} required={required} id={fieldId} className={wrapperClassName}>
        <select
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={Boolean(error)}
          className={cn(control, 'h-11 pr-8', error && 'border-red-400', className)}
          {...props}
        >
          {children}
        </select>
      </FieldWrapper>
    )
  },
)

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & BaseProps>(
  function Textarea({ label, hint, error, wrapperClassName, className, id, required, ...props }, ref) {
    const autoId = useId()
    const fieldId = id ?? autoId
    return (
      <FieldWrapper label={label} hint={hint} error={error} required={required} id={fieldId} className={wrapperClassName}>
        <textarea
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={Boolean(error)}
          className={cn(control, 'min-h-24 py-2.5', error && 'border-red-400', className)}
          {...props}
        />
      </FieldWrapper>
    )
  },
)

export function Checkbox({ label, description, checked, onChange, disabled }: {
  label: ReactNode; description?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean
}) {
  const id = useId()
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3.5 hover:bg-slate-50">
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-4 rounded border-slate-300 accent-brand-700"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  )
}
