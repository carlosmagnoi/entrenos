import type { Periodicity } from '@/types/database'

export interface PeriodDates {
  period: number
  competence: string
  dueDate: string
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function lastDayOfMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/**
 * Calcula competência e vencimento de um período.
 * Espelha private.period_dates() no banco — o banco é a fonte oficial;
 * esta função serve para pré-visualização nos formulários.
 */
export function periodDates(start: string, periodicity: Periodicity, dueDay: number, period: number): PeriodDates {
  const [sy, sm, sd] = start.split('-').map(Number)
  if (periodicity === 'weekly' || periodicity === 'biweekly') {
    const step = periodicity === 'weekly' ? 7 : 14
    const d = new Date(Date.UTC(sy, sm - 1, sd))
    d.setUTCDate(d.getUTCDate() + (period - 1) * step)
    const due = d.toISOString().slice(0, 10)
    return { period, competence: due, dueDate: due }
  }
  const months = periodicity === 'monthly' ? 1 : periodicity === 'bimonthly' ? 2 : 3
  const total = (sm - 1) + (period - 1) * months
  const y = sy + Math.floor(total / 12)
  const m = (total % 12) + 1
  const day = Math.min(dueDay, lastDayOfMonth(y, m))
  return { period, competence: iso(y, m, 1), dueDate: iso(y, m, day) }
}

export function buildSchedule(start: string, periodicity: Periodicity, dueDay: number, periods: number): PeriodDates[] {
  return Array.from({ length: periods }, (_, i) => periodDates(start, periodicity, dueDay, i + 1))
}

export function usesDueDay(periodicity: Periodicity): boolean {
  return periodicity === 'monthly' || periodicity === 'bimonthly' || periodicity === 'quarterly'
}
