import { toNumber, type ContributionView, type EffectiveStatus, type Payment } from '@/types/database'

/** Soma com arredondamento em centavos (evita erros de ponto flutuante). */
export function sumMoney(values: Array<number | string>): number {
  const cents = values.reduce<number>((acc, v) => acc + Math.round(toNumber(v) * 100), 0)
  return cents / 100
}

/** Situação efetiva de uma contribuição na data de referência. */
export function effectiveStatus(status: string, dueDate: string, today: string): EffectiveStatus {
  if (status === 'paid' || status === 'cancelled') return status
  return dueDate < today ? 'overdue' : 'pending'
}

export interface ContributionTotals {
  expected: number
  confirmed: number
  pending: number
  overdue: number
  paidCount: number
  pendingCount: number
  overdueCount: number
  total: number
  complianceRate: number
}

/** Indicadores agregados a partir dos registros de contribuições (excluindo canceladas). */
export function contributionTotals(rows: ContributionView[], today: string): ContributionTotals {
  const active = rows.filter((r) => r.status !== 'cancelled')
  let expected = 0, confirmed = 0, pending = 0, overdue = 0
  let paidCount = 0, pendingCount = 0, overdueCount = 0
  for (const r of active) {
    const exp = Math.round(toNumber(r.expected_amount) * 100)
    const paid = Math.round(toNumber(r.paid_amount) * 100)
    expected += exp
    confirmed += paid
    const st = effectiveStatus(r.status, r.due_date, today)
    if (st === 'paid') paidCount++
    else if (st === 'overdue') { overdueCount++; overdue += exp - paid }
    else { pendingCount++; pending += exp - paid }
  }
  const dueSoFar = paidCount + overdueCount
  return {
    expected: expected / 100,
    confirmed: confirmed / 100,
    pending: pending / 100,
    overdue: overdue / 100,
    paidCount, pendingCount, overdueCount,
    total: active.length,
    complianceRate: dueSoFar === 0 ? 1 : paidCount / dueSoFar,
  }
}

export interface MonthlyPoint {
  month: string // YYYY-MM
  expected: number
  confirmed: number
}

/** Evolução mensal: previsto por mês de vencimento x confirmado por mês de pagamento. */
export function monthlySeries(rows: ContributionView[], payments: Payment[], fromMonth?: string, toMonth?: string): MonthlyPoint[] {
  const map = new Map<string, { expected: number; confirmed: number }>()
  const bump = (month: string, key: 'expected' | 'confirmed', cents: number) => {
    const cur = map.get(month) ?? { expected: 0, confirmed: 0 }
    cur[key] += cents
    map.set(month, cur)
  }
  for (const r of rows) {
    if (r.status === 'cancelled') continue
    bump(r.due_date.slice(0, 7), 'expected', Math.round(toNumber(r.expected_amount) * 100))
  }
  for (const p of payments) {
    if (p.status !== 'confirmed') continue
    bump(p.paid_on.slice(0, 7), 'confirmed', Math.round(toNumber(p.amount) * 100))
  }
  return [...map.entries()]
    .filter(([m]) => (!fromMonth || m >= fromMonth) && (!toMonth || m <= toMonth))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, expected: v.expected / 100, confirmed: v.confirmed / 100 }))
}

/** Distribuição dos pagamentos confirmados por forma de pagamento. */
export function paymentDistribution(payments: Payment[]): Array<{ method: string; total: number; count: number }> {
  const map = new Map<string, { total: number; count: number }>()
  for (const p of payments) {
    if (p.status !== 'confirmed') continue
    const cur = map.get(p.method) ?? { total: 0, count: 0 }
    cur.total += Math.round(toNumber(p.amount) * 100)
    cur.count += 1
    map.set(p.method, cur)
  }
  return [...map.entries()]
    .map(([method, v]) => ({ method, total: v.total / 100, count: v.count }))
    .sort((a, b) => b.total - a.total)
}

/** Adimplência por participante: % de contribuições vencidas que foram pagas. */
export function memberCompliance(rows: ContributionView[], today: string) {
  const map = new Map<string, { name: string; paid: number; overdue: number }>()
  for (const r of rows) {
    if (r.status === 'cancelled') continue
    const st = effectiveStatus(r.status, r.due_date, today)
    if (st === 'pending') continue
    const cur = map.get(r.member_id) ?? { name: r.member_name, paid: 0, overdue: 0 }
    if (st === 'paid') cur.paid++
    else cur.overdue++
    map.set(r.member_id, cur)
  }
  return [...map.entries()].map(([memberId, v]) => ({
    memberId, name: v.name, paid: v.paid, overdue: v.overdue,
    rate: v.paid + v.overdue === 0 ? 1 : v.paid / (v.paid + v.overdue),
  }))
}

/** Saldo calculado dos registros: entradas - saídas. NÃO é saldo bancário. */
export function ledgerBalance(entries: Array<{ direction: 'in' | 'out'; amount: number | string }>): number {
  const cents = entries.reduce((acc, e) => acc + (e.direction === 'in' ? 1 : -1) * Math.round(toNumber(e.amount) * 100), 0)
  return cents / 100
}
