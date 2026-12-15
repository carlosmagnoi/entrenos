/** Exportação de relatórios em CSV e PDF (sem dependência de servidor). */

export interface ReportColumn { header: string; align?: 'left' | 'right' }
export interface ReportTable {
  title: string
  columns: ReportColumn[]
  rows: string[][]
  totals?: string[]
}

export interface ReportDocument {
  title: string
  subtitle: string
  generatedAt: string
  summary?: Array<{ label: string; value: string }>
  tables: ReportTable[]
  disclaimer: string
}

function csvCell(v: string): string {
  const s = v.replace(/ /g, ' ')
  // Neutraliza fórmulas em planilhas (CSV injection)
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\s?R\$/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** CSV com separador ";" e BOM (abre corretamente no Excel em pt-BR). */
export function toCsv(table: ReportTable): string {
  const lines = [table.columns.map((c) => csvCell(c.header)).join(';')]
  for (const r of table.rows) lines.push(r.map(csvCell).join(';'))
  if (table.totals) lines.push(table.totals.map(csvCell).join(';'))
  return '﻿' + lines.join('\r\n')
}

export function downloadBlob(content: BlobPart, filename: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function slugify(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

/** Helvetica padrão do PDF não tem alguns glifos (espaço fino, sinal de menos). */
const pdfText = (v: string) => v.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2212/g, '-')

export async function exportPdf(doc: ReportDocument, filename: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const brand: [number, number, number] = [11, 61, 46]
  const emerald: [number, number, number] = [16, 185, 129]

  // Cabeçalho
  pdf.setFillColor(...brand)
  pdf.rect(0, 0, pageWidth, 70, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(18)
  pdf.text('EntreNós', 40, 32)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.text('Juntos fica mais fácil realizar.', 40, 48)
  pdf.text(`Gerado em ${doc.generatedAt}`, pageWidth - 40, 48, { align: 'right' })

  pdf.setTextColor(15, 23, 42)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(15)
  pdf.text(pdfText(doc.title), 40, 100)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.setTextColor(100, 116, 139)
  pdf.text(pdfText(doc.subtitle), 40, 116)

  let y = 136
  if (doc.summary?.length) {
    const colW = (pageWidth - 80) / Math.min(4, doc.summary.length)
    doc.summary.forEach((s, i) => {
      const col = i % 4
      const row = Math.floor(i / 4)
      const x = 40 + col * colW
      const yy = y + row * 46
      pdf.setDrawColor(229, 235, 232)
      pdf.roundedRect(x, yy, colW - 8, 38, 6, 6, 'S')
      pdf.setFontSize(8)
      pdf.setTextColor(100, 116, 139)
      pdf.text(pdfText(s.label), x + 8, yy + 14)
      pdf.setFontSize(11)
      pdf.setTextColor(...brand)
      pdf.setFont('helvetica', 'bold')
      pdf.text(pdfText(s.value), x + 8, yy + 29)
      pdf.setFont('helvetica', 'normal')
    })
    y += Math.ceil(doc.summary.length / 4) * 46 + 10
  }

  for (const t of doc.tables) {
    pdf.setFontSize(11)
    pdf.setTextColor(15, 23, 42)
    pdf.setFont('helvetica', 'bold')
    if (y > pdf.internal.pageSize.getHeight() - 100) { pdf.addPage(); y = 50 }
    pdf.text(pdfText(t.title), 40, y + 12)
    pdf.setFont('helvetica', 'normal')
    autoTable(pdf, {
      startY: y + 20,
      head: [t.columns.map((c) => pdfText(c.header))],
      body: t.rows.map((r) => r.map(pdfText)),
      foot: t.totals ? [t.totals.map(pdfText)] : undefined,
      margin: { left: 40, right: 40 },
      styles: { fontSize: 8, cellPadding: 5, textColor: [30, 41, 59], lineColor: [229, 235, 232], lineWidth: 0.5 },
      headStyles: { fillColor: brand, textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [238, 247, 243], textColor: brand, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 249] },
      columnStyles: Object.fromEntries(t.columns.map((c, i) => [i, { halign: c.align ?? 'left' }])),
    })
    // @ts-expect-error lastAutoTable é adicionado pelo plugin
    y = (pdf.lastAutoTable?.finalY ?? y) + 24
  }

  // Rodapé em todas as páginas
  const pages = pdf.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i)
    const h = pdf.internal.pageSize.getHeight()
    pdf.setDrawColor(...emerald)
    pdf.line(40, h - 44, pageWidth - 40, h - 44)
    pdf.setFontSize(7)
    pdf.setTextColor(100, 116, 139)
    pdf.text(pdf.splitTextToSize(pdfText(doc.disclaimer), pageWidth - 140), 40, h - 32)
    pdf.text(`Página ${i} de ${pages}`, pageWidth - 40, h - 32, { align: 'right' })
  }
  pdf.save(filename)
}
