import { describe, expect, it } from 'vitest'
import { buildSchedule, periodDates } from './schedule'

describe('periodDates', () => {
  it('mensal: vencimento no dia configurado', () => {
    expect(periodDates('2026-10-01', 'monthly', 10, 1)).toEqual({ period: 1, competence: '2026-10-01', dueDate: '2026-10-10' })
    expect(periodDates('2026-10-01', 'monthly', 10, 5)).toEqual({ period: 5, competence: '2027-02-01', dueDate: '2027-02-10' })
  })
  it('mensal: ajusta dia 31 para o último dia do mês', () => {
    expect(periodDates('2027-01-15', 'monthly', 31, 2).dueDate).toBe('2027-02-28')
    expect(periodDates('2028-01-15', 'monthly', 31, 2).dueDate).toBe('2028-02-29')
  })
  it('bimestral e trimestral', () => {
    expect(periodDates('2026-11-01', 'bimonthly', 5, 2).dueDate).toBe('2027-01-05')
    expect(periodDates('2026-11-01', 'quarterly', 5, 3).dueDate).toBe('2027-05-05')
  })
  it('semanal e quinzenal contam a partir da data de início', () => {
    expect(periodDates('2026-12-01', 'weekly', 1, 3).dueDate).toBe('2026-12-15')
    expect(periodDates('2026-12-20', 'biweekly', 1, 2).dueDate).toBe('2027-01-03')
  })
  it('buildSchedule gera a quantidade de períodos', () => {
    const s = buildSchedule('2026-10-01', 'monthly', 10, 12)
    expect(s).toHaveLength(12)
    expect(s[11].dueDate).toBe('2027-09-10')
  })
})
