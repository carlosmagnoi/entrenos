import { describe, expect, it } from 'vitest'
import { slugify, toCsv } from './export'

describe('toCsv', () => {
  it('usa ponto e vírgula, BOM e escapa aspas', () => {
    const csv = toCsv({ title: 't', columns: [{ header: 'Nome' }, { header: 'Valor' }], rows: [['Ana "Bia"', 'R$ 10,00']], totals: ['Total', 'R$ 10,00'] })
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('"Ana ""Bia"""')
    expect(csv.split('\r\n')).toHaveLength(3)
  })
  it('neutraliza fórmulas', () => {
    const csv = toCsv({ title: 't', columns: [{ header: 'x' }], rows: [['=HYPERLINK("x")'], ['-R$ 5,00'], ['-12']] })
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain('-R$ 5,00')
    expect(csv).toContain('\r\n-12')
  })
  it('slugify', () => {
    expect(slugify('Grupo da Família!')).toBe('grupo-da-familia')
  })
})
