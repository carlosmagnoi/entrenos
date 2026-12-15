import { describe, expect, it } from 'vitest'
import { addDays, formatCompetence, formatCurrency, formatDate, formatPhone, maskMoney, parseMoneyInput, todaySP } from './format'

const nbsp = (s: string) => s.replace(/ /g, ' ')

describe('formatação brasileira', () => {
  it('moeda', () => {
    expect(nbsp(formatCurrency(1234.5))).toBe('R$ 1.234,50')
    expect(nbsp(formatCurrency('99.9'))).toBe('R$ 99,90')
  })
  it('datas sem deslocamento de fuso', () => {
    expect(formatDate('2026-01-01')).toBe('01/01/2026')
    expect(formatCompetence('2026-10-01')).toBe('10/2026')
  })
  it('hoje no fuso de São Paulo', () => {
    expect(todaySP(new Date('2026-12-16T02:00:00Z'))).toBe('2026-12-15')
    expect(todaySP(new Date('2026-12-16T03:30:00Z'))).toBe('2026-12-16')
  })
  it('máscara monetária', () => {
    expect(parseMoneyInput('R$ 1.234,56')).toBe(1234.56)
    expect(parseMoneyInput('')).toBe(0)
    expect(maskMoney(1234.5)).toBe('1.234,50')
  })
  it('telefone e datas', () => {
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321')
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  })
})
