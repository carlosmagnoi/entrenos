import { APP } from '@/config/app'

const currencyFmt = new Intl.NumberFormat(APP.locale, { style: 'currency', currency: APP.currency })
const numberFmt = new Intl.NumberFormat(APP.locale)
const percentFmt = new Intl.NumberFormat(APP.locale, { style: 'percent', maximumFractionDigits: 1 })

export function formatCurrency(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? Number(value) : value ?? 0
  return currencyFmt.format(Number.isFinite(n) ? n : 0)
}

export function formatNumber(value: number): string {
  return numberFmt.format(value)
}

export function formatPercent(ratio: number): string {
  return percentFmt.format(Number.isFinite(ratio) ? ratio : 0)
}

/** Datas "puras" (YYYY-MM-DD) vindas do banco: formata sem conversão de fuso. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (m && value.length <= 10) return `${m[3]}/${m[2]}/${m[1]}`
  return new Intl.DateTimeFormat(APP.locale, { timeZone: APP.timeZone, dateStyle: 'short' }).format(new Date(value))
}

/** Data e hora (timestamptz) no fuso America/Sao_Paulo. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(APP.locale, {
    timeZone: APP.timeZone, dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(value))
}

/** Competência MM/AAAA a partir de YYYY-MM-DD. */
export function formatCompetence(value: string | null | undefined): string {
  if (!value) return '—'
  const [y, m] = value.split('-')
  return `${m}/${y}`
}

export function formatMonthShort(value: string): string {
  const [y, m] = value.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1, 15))
  const label = new Intl.DateTimeFormat(APP.locale, { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '')
  return `${label}/${String(y).slice(2)}`
}

/** Hoje (YYYY-MM-DD) no fuso de São Paulo. */
export function todaySP(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
  return parts
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Máscara monetária brasileira: converte dígitos digitados em valor.
 * "123456" → 1234.56
 */
export function parseMoneyInput(raw: string): number {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return 0
  return Number(digits) / 100
}

export function maskMoney(value: number): string {
  return new Intl.NumberFormat(APP.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function formatPhone(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}
