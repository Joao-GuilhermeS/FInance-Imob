import type { jsPDF } from 'jspdf'
import type { RowInput } from 'jspdf-autotable'
import { money } from './domain'
import { reportCell } from './report-export'
import type { Report } from './report-export'

type Color = [number, number, number]
const ink: Color = [24, 24, 27], muted: Color = [95, 95, 104], line: Color = [212, 212, 216], fill: Color = [244, 244, 245], negative: Color = [185, 28, 28]
const margin = 12
/** As fontes padrão do PDF não têm o sinal tipográfico de menos nem o travessão longo de alguns textos. */
const plain = (value: string) => value.replace(/\u2212/g, '-').replace(/[\u00a0\u202f]/g, ' ')

/** Documento técnico: preto sobre branco, linhas finas, valores à direita e total no fim. */
export async function reportPdf(source: Report, stamp: string): Promise<jsPDF> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const kept = source.columns.map((column, i) => !column.optional || source.rows.some(row => row[i] !== ''))
  const columns = source.columns.filter((_, i) => kept[i]), rows = source.rows.map(row => row.filter((_, i) => kept[i]))
  const { document } = source
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' })
  const width = doc.internal.pageSize.getWidth(), height = doc.internal.pageSize.getHeight(), right = width - margin, inner = width - 2 * margin
  const write = (value: string | string[], x: number, y: number, size: number, options: { bold?: boolean; color?: Color; align?: 'right' } = {}) => {
    doc.setFont('helvetica', options.bold ? 'bold' : 'normal').setFontSize(size).setTextColor(...(options.color || ink))
    doc.text(value, x, y, { align: options.align })
  }
  const wrap = (value: string, size: number, space: number, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
    return doc.splitTextToSize(plain(value), space) as string[]
  }
  const rule = (y: number, color = line, weight = 0.2) => { doc.setDrawColor(...color).setLineWidth(weight).line(margin, y, right, y) }

  const title = wrap(source.title, 14, inner - 60, true)
  write('Finance Imob', margin, 13, 8, { color: muted })
  write(title, margin, 19.5, 14, { bold: true })
  write(`Emitido em ${stamp}`, right, 13, 8, { color: muted, align: 'right' })
  if (document) write(`${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`, right, 19.5, 8, { color: muted, align: 'right' })
  let y = 23 + (title.length - 1) * 6
  rule(y, ink, 0.4)
  y += 5
  if (document) {
    const perRow = width > height ? 4 : 3, space = inner / perRow
    for (let start = 0; start < document.criteria.length; start += perRow) {
      const cells = document.criteria.slice(start, start + perRow).map(([label, value]) => ({ label, lines: wrap(value, 9, space - 4) }))
      cells.forEach(({ label, lines }, i) => { write(label, margin + i * space, y, 7.5, { color: muted }); write(lines, margin + i * space, y + 4.2, 9) })
      y += 6.5 + Math.max(...cells.map(cell => cell.lines.length)) * 3.8
    }
    if (document.summary.length) {
      const box = inner / document.summary.length
      doc.setDrawColor(...line).setLineWidth(0.2).rect(margin, y - 2.5, inner, 13)
      document.summary.forEach(([label, value], i) => {
        if (i) doc.line(margin + i * box, y - 2.5, margin + i * box, y + 10.5)
        write(label, margin + i * box + 3, y + 1.8, 7.5, { color: muted })
        write(plain(money(value)), margin + i * box + 3, y + 7.6, 11, { bold: true, color: value < 0 ? negative : ink })
      })
      y += 14.5
    }
  } else {
    const lines = wrap(source.notes.join('\n'), 8, inner)
    write(lines, margin, y, 8, { color: muted })
    y += lines.length * 3.6
  }

  const totals = columns.some(column => column.total) && rows.length > 0
  const first = columns.findIndex(column => column.total)
  const foot: RowInput[] = totals ? [[{ content: 'Total', colSpan: first, styles: { halign: 'left' } }, ...columns.slice(first).map((column, i) => column.total ? plain(money(rows.reduce((sum, row) => sum + (Number(row[first + i]) || 0), 0))) : '')]] : []
  const unbroken = columns.map(column => column.kind === 'money' || column.kind === 'date')
  autoTable(doc, {
    startY: y + 1, theme: 'plain', showFoot: 'lastPage', rowPageBreak: 'avoid',
    head: [columns.map(column => column.label)], body: rows.map(row => row.map((value, i) => plain(reportCell(value, columns[i])))), foot,
    margin: { left: margin, right: margin, top: 18, bottom: 15 },
    styles: { font: 'helvetica', fontSize: columns.length > 9 ? 7.5 : 8, textColor: ink, cellPadding: { vertical: 1.5, horizontal: 1.4 }, overflow: 'linebreak', valign: 'top', lineColor: line },
    headStyles: { fontStyle: 'bold', fillColor: fill, valign: 'bottom', lineWidth: { top: 0.2, bottom: 0.3 } },
    bodyStyles: { lineWidth: { bottom: 0.1 } },
    footStyles: { fontStyle: 'bold', lineWidth: { top: 0.4 }, lineColor: ink },
    didParseCell: ({ cell, column, row, section }) => {
      const { kind, label } = columns[column.index]
      if (kind === 'money' && cell.colSpan === 1) cell.styles.halign = 'right'
      if (unbroken[column.index] && section === 'body') cell.styles.cellWidth = 'wrap'
      if (kind !== 'money' && columns[column.index - 1]?.kind === 'money') cell.styles.cellPadding = { vertical: 1.5, right: 1.4, left: 4 }
      if (label === 'Valor pago') cell.styles.fontStyle = 'bold'
      const value = section === 'body' ? rows[row.index][column.index] : 0
      if (kind === 'money' && (typeof value === 'number' && value < 0 || section === 'foot' && cell.text[0]?.startsWith('-'))) cell.styles.textColor = negative
    },
    didDrawPage: ({ pageNumber }) => {
      if (pageNumber === 1) return
      write(plain(source.title), margin, 11, 9, { bold: true })
      if (document?.criteria.length) write(plain(document.criteria[0].join(': ')), right, 11, 8, { color: muted, align: 'right' })
    },
  })

  if (document?.remarks) {
    const lines = wrap(`Notas: ${document.remarks}`, 7.5, inner)
    let end = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
    if (end + lines.length * 3.4 > height - 13) { doc.addPage(); end = 16 }
    write(lines, margin, end, 7.5, { color: muted })
  }
  const count = doc.getNumberOfPages()
  for (let page = 1; page <= count; page++) {
    doc.setPage(page); rule(height - 11)
    write('Finance Imob', margin, height - 7, 7.5, { color: muted })
    write(`Página ${page} de ${count}`, right, height - 7, 7.5, { color: muted, align: 'right' })
  }
  return doc
}
