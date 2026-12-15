import { describe, expect, it } from 'vitest'
import { groupSchema, registerSchema, validate } from './schemas'

describe('validações', () => {
  it('cadastro exige senha forte e confirmação', () => {
    const r = validate(registerSchema, { fullName: 'Ana Souza', email: 'ana@x.com', password: 'abc', confirm: 'abd', accept: true })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.password).toMatch(/8 caracteres/)
    }
    const ok = validate(registerSchema, { fullName: 'Ana Souza', email: 'ana@x.com', password: 'senha1234', confirm: 'senha1234', accept: true })
    expect(ok.ok).toBe(true)
  })
  it('grupo valida limites', () => {
    const r = validate(groupSchema, {
      name: 'AB', description: '', max_participants: 1, contribution_amount: 0, periodicity: 'monthly', due_day: 40,
      start_date: '', duration_periods: 0, contemplation_method: 'bid', contemplation_notes: '', show_financial_summary: true, show_payment_board: false,
    })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(
      ['contribution_amount', 'due_day', 'duration_periods', 'max_participants', 'name', 'start_date'])
  })
})
