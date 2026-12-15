import { describe, expect, it } from 'vitest'
import type { ContributionView, Payment } from '@/types/database'
import { contributionTotals, effectiveStatus, ledgerBalance, memberCompliance, monthlySeries, paymentDistribution, sumMoney } from './finance'

function c(partial: Partial<ContributionView>): ContributionView {
  return {
    id: crypto.randomUUID(), group_id: 'g', schedule_id: 's', member_id: 'm1', competence: '2026-10-01',
    expected_amount: '100.00', due_date: '2026-10-10', paid_at: null, status: 'pending', notes: null,
    cancelled_reason: null, cancelled_at: null, created_at: '', effective_status: 'pending', paid_amount: 0,
    member_name: 'Ana', period_number: 1, ...partial,
  }
}

function p(partial: Partial<Payment>): Payment {
  return {
    id: crypto.randomUUID(), contribution_id: 'c', group_id: 'g', member_id: 'm1', amount: 100, paid_on: '2026-10-05',
    method: 'pix', receipt_document_id: null, status: 'confirmed', notes: null, confirmed_by: null,
    confirmed_at: '', reversed_by: null, reversed_at: null, reversal_reason: null, ...partial,
  }
}

describe('sumMoney', () => {
  it('evita erro de ponto flutuante', () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3)
    expect(sumMoney(['10.10', '20.20', 30.3])).toBe(60.6)
  })
})

describe('effectiveStatus', () => {
  it('pendente vencido vira atrasado', () => {
    expect(effectiveStatus('pending', '2026-12-10', '2026-12-15')).toBe('overdue')
    expect(effectiveStatus('pending', '2026-12-15', '2026-12-15')).toBe('pending')
    expect(effectiveStatus('paid', '2026-01-01', '2026-12-15')).toBe('paid')
    expect(effectiveStatus('cancelled', '2026-01-01', '2026-12-15')).toBe('cancelled')
    expect(effectiveStatus('overdue', '2027-01-01', '2026-12-15')).toBe('pending')
  })
})

describe('contributionTotals', () => {
  const today = '2026-12-15'
  const rows = [
    c({ status: 'paid', paid_amount: '100', due_date: '2026-10-10' }),
    c({ status: 'pending', paid_amount: '40', due_date: '2026-11-10' }), // atrasado com pagamento parcial
    c({ status: 'pending', due_date: '2027-01-10' }),
    c({ status: 'cancelled', due_date: '2027-02-10' }),
  ]
  const t = contributionTotals(rows, today)
  it('calcula totais sem canceladas', () => {
    expect(t.expected).toBe(300)
    expect(t.confirmed).toBe(140)
    expect(t.overdue).toBe(60)
    expect(t.pending).toBe(100)
    expect(t.total).toBe(3)
  })
  it('calcula adimplência sobre contribuições já vencidas', () => {
    expect(t.paidCount).toBe(1)
    expect(t.overdueCount).toBe(1)
    expect(t.complianceRate).toBe(0.5)
  })
  it('sem vencimentos, adimplência é 100%', () => {
    expect(contributionTotals([c({ due_date: '2027-01-10' })], today).complianceRate).toBe(1)
  })
})

describe('monthlySeries e distribuição', () => {
  it('agrupa previsto por vencimento e confirmado por data de pagamento', () => {
    const s = monthlySeries(
      [c({ due_date: '2026-10-10' }), c({ due_date: '2026-11-10' })],
      [p({ paid_on: '2026-10-05', amount: 100 }), p({ paid_on: '2026-10-20', amount: '50.50', status: 'reversed' })],
    )
    expect(s).toEqual([
      { month: '2026-10', expected: 100, confirmed: 100 },
      { month: '2026-11', expected: 100, confirmed: 0 },
    ])
  })
  it('ignora pagamentos estornados na distribuição', () => {
    const d = paymentDistribution([p({ method: 'pix', amount: 10 }), p({ method: 'cash', amount: 30 }), p({ method: 'pix', status: 'reversed' })])
    expect(d).toEqual([{ method: 'cash', total: 30, count: 1 }, { method: 'pix', total: 10, count: 1 }])
  })
})

describe('memberCompliance', () => {
  it('calcula adimplência por participante', () => {
    const r = memberCompliance([
      c({ member_id: 'a', member_name: 'A', status: 'paid', due_date: '2026-10-10' }),
      c({ member_id: 'a', member_name: 'A', status: 'pending', due_date: '2026-11-10' }),
      c({ member_id: 'b', member_name: 'B', status: 'pending', due_date: '2027-11-10' }),
    ], '2026-12-15')
    expect(r).toEqual([{ memberId: 'a', name: 'A', paid: 1, overdue: 1, rate: 0.5 }])
  })
})

describe('ledgerBalance', () => {
  it('entradas menos saídas', () => {
    expect(ledgerBalance([
      { direction: 'in', amount: '100.10' }, { direction: 'in', amount: 200.2 }, { direction: 'out', amount: '0.30' },
    ])).toBe(300)
  })
})
