import { Input } from './Field'
import { maskMoney, parseMoneyInput } from '@/lib/format'
import type { ReactNode } from 'react'

/** Campo monetário com máscara brasileira (R$ 1.234,56). */
export function MoneyInput({ value, onChange, label, hint, error, required, disabled, id }: {
  value: number; onChange: (v: number) => void; label?: ReactNode; hint?: ReactNode; error?: string
  required?: boolean; disabled?: boolean; id?: string
}) {
  return (
    <Input
      id={id}
      label={label}
      hint={hint}
      error={error}
      required={required}
      disabled={disabled}
      inputMode="numeric"
      leading="R$"
      className="tabular"
      value={value ? maskMoney(value) : ''}
      placeholder="0,00"
      onChange={(e) => onChange(parseMoneyInput(e.target.value))}
    />
  )
}
