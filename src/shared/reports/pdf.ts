import logoUrl from '../assets/logo-isotype.svg'
import type { ReportCell, ReportColumn, ReportDocument, ReportTable, ReportTone } from './types'

type Rgb = [number, number, number]
const NAVY: Rgb = [15, 42, 61]
const BLUE: Rgb = [46, 134, 193]
const MUTED: Rgb = [92, 112, 128]
const BORDER: Rgb = [217, 225, 232]
const SOFT: Rgb = [244, 247, 250]
const tones: Record<ReportTone, { fill: Rgb; text: Rgb }> = {
  good: { fill: [227, 244, 232], text: [30, 122, 58] },
  warn: { fill: [255, 241, 214], text: [151, 99, 0] },
  bad: { fill: [253, 227, 227], text: [179, 38, 30] },
  neutral: { fill: SOFT, text: NAVY },
}

/** El logo SVG convertido a PNG para incrustarlo. */
async function logoPng(): Promise<string | null> {
  try {
    const image = new Image()
    image.src = logoUrl
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    canvas.getContext('2d')!.drawImage(image, 0, 0, 128, 128)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

export function formatCell(value: ReportCell, format: ReportColumn['format'], locale: string): string {
  if (value == null || value === '') return '—'
  if (typeof value === 'string') {
    if (format === 'datetime') {
      const date = new Date(value)
      return Number.isFinite(date.getTime()) ? date.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : value
    }
    return value
  }
  const digits = format === 'int' ? 0 : format === 'dec2' ? 2 : 1
  const text = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  return format === 'pct' ? `${text} %` : text
}

export async function buildPdf(report: ReportDocument, locale: string): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 14
  const contentWidth = pageWidth - margin * 2
  let y = 0

  // Cabecera de la primera página
  doc.setFillColor(...NAVY)
  doc.rect(0, 0, pageWidth, 34, 'F')
  const logo = await logoPng()
  if (logo) doc.addImage(logo, 'PNG', margin, 9, 12, 12)
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('SenseWork', margin + 15, 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(190, 212, 228)
  doc.text('ZenRoom', margin + 15, 19)
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.text(report.title, pageWidth - margin, 15, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(190, 212, 228)
  doc.text(report.subtitle, pageWidth - margin, 22, { align: 'right' })
  y = 42

  // Datos del reporte en dos columnas
  doc.setFontSize(9)
  report.meta.forEach(([label, value], index) => {
    const x = margin + (index % 2) * (contentWidth / 2)
    const rowY = y + Math.floor(index / 2) * 6
    doc.setTextColor(...MUTED)
    doc.text(`${label}:`, x, rowY)
    doc.setTextColor(...NAVY)
    doc.setFont('helvetica', 'bold')
    doc.text(value, x + doc.getTextWidth(`${label}: `), rowY)
    doc.setFont('helvetica', 'normal')
  })
  y += Math.ceil(report.meta.length / 2) * 6 + 4

  // KPI en tarjetas
  if (report.kpis.length) {
    const perRow = Math.min(4, report.kpis.length)
    const gap = 4
    const boxWidth = (contentWidth - gap * (perRow - 1)) / perRow
    const boxHeight = 22
    report.kpis.forEach((kpi, index) => {
      if (index && index % perRow === 0) y += boxHeight + gap
      const x = margin + (index % perRow) * (boxWidth + gap)
      const tone = tones[kpi.tone ?? 'neutral']
      doc.setFillColor(...tone.fill)
      doc.setDrawColor(...BORDER)
      doc.roundedRect(x, y, boxWidth, boxHeight, 2.5, 2.5, 'FD')
      doc.setFontSize(8)
      doc.setTextColor(...MUTED)
      doc.text(kpi.label, x + 4, y + 6, { maxWidth: boxWidth - 8 })
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(15)
      doc.setTextColor(...tone.text)
      doc.text(kpi.value, x + 4, y + 14)
      doc.setFont('helvetica', 'normal')
      if (kpi.detail) {
        doc.setFontSize(7.5)
        doc.setTextColor(...MUTED)
        doc.text(kpi.detail, x + 4, y + 19, { maxWidth: boxWidth - 8 })
      }
    })
    y += boxHeight + 8
  }

  const heading = (text: string, needed: number) => {
    if (y + needed > pageHeight - 18) { doc.addPage(); y = 18 }
    doc.setFillColor(...BLUE)
    doc.rect(margin, y - 3.6, 1.2, 4.6, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.setTextColor(...NAVY)
    doc.text(text, margin + 3.5, y)
    doc.setFont('helvetica', 'normal')
    y += 5
  }

  const table = (section: ReportTable) => {
    const rows = section.pdfLimit ? section.rows.slice(0, section.pdfLimit) : section.rows
    heading(section.title, 22)
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [section.columns.map(column => column.header)],
      body: rows.map(row => section.columns.map(column => formatCell(row[column.key], column.format, locale))),
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, textColor: NAVY, lineColor: BORDER, lineWidth: 0.2, overflow: 'linebreak' },
      headStyles: { fillColor: BLUE, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 252, 253] },
      columnStyles: Object.fromEntries(section.columns.map((column, index) => [index, { halign: column.format && column.format !== 'text' && column.format !== 'datetime' ? 'right' : 'left' }])),
      didParseCell: data => {
        if (data.section !== 'body' || !section.toneOf) return
        const tone = section.toneOf(rows[data.row.index], section.columns[data.column.index].key)
        if (tone && tone !== 'neutral') { data.cell.styles.fillColor = tones[tone].fill; data.cell.styles.textColor = tones[tone].text; data.cell.styles.fontStyle = 'bold' }
      },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4
    const note = section.pdfLimit && section.rows.length > section.pdfLimit ? `${section.note ?? ''} (${rows.length}/${section.rows.length})`.trim() : section.note
    if (note) { doc.setFontSize(8); doc.setTextColor(...MUTED); doc.text(note, margin, y + 1, { maxWidth: contentWidth }); y += 6 }
    y += 4
  }

  for (const section of report.sections) {
    if (section.kind === 'chart') {
      const height = contentWidth * section.height / section.width
      heading(section.title, height + 8)
      doc.setDrawColor(...BORDER)
      doc.roundedRect(margin, y, contentWidth, height + 2, 2, 2, 'S')
      doc.addImage(section.image, 'PNG', margin + 1, y + 1, contentWidth - 2, height, undefined, 'FAST')
      y += height + 4
      if (section.note) { doc.setFontSize(8); doc.setTextColor(...MUTED); doc.text(section.note, margin, y + 1, { maxWidth: contentWidth }); y += 6 }
      y += 5
    } else if (section.kind === 'table') {
      table(section)
    } else {
      const lines = section.lines.flatMap(line => doc.splitTextToSize(`•  ${line}`, contentWidth - 4) as string[])
      if (section.title) heading(section.title, lines.length * 4.6 + 6)
      doc.setFontSize(9)
      doc.setTextColor(...NAVY)
      for (const line of lines) {
        if (y > pageHeight - 18) { doc.addPage(); y = 18 }
        doc.text(line, margin + 2, y)
        y += 4.6
      }
      y += 5
    }
  }

  // Pie con fecha y número de página en todas las hojas
  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page++) {
    doc.setPage(page)
    doc.setDrawColor(...BORDER)
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11)
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(`SenseWork · ${report.generatedLabel}`, margin, pageHeight - 6.5)
    doc.text(`${report.pageLabel} ${page} / ${total}`, pageWidth - margin, pageHeight - 6.5, { align: 'right' })
  }
  return doc.output('blob')
}
