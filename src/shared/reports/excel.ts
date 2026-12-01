import type { ReportCell, ReportColumn, ReportDocument, ReportTable, ReportTone } from './types'

const NAVY = 'FF0F2A3D'
const BLUE = 'FF2E86C1'
const MUTED = 'FF5C7080'
const BORDER = 'FFD9E1E8'
const ZEBRA = 'FFF8FBFD'
const tones: Record<ReportTone, { fill: string; text: string }> = {
  good: { fill: 'FFE3F4E8', text: 'FF1E7A3A' },
  warn: { fill: 'FFFFF1D6', text: 'FF976300' },
  bad: { fill: 'FFFDE3E3', text: 'FFB3261E' },
  neutral: { fill: 'FFF4F7FA', text: NAVY },
}
const numberFormats: Partial<Record<NonNullable<ReportColumn['format']>, string>> = {
  int: '#,##0', dec1: '#,##0.0', dec2: '#,##0.00', pct: '0.0" %"', datetime: 'dd/mm/yyyy hh:mm',
}

/** Excel guarda las fechas sin zona: se escriben con la hora local de quien descarga. */
function excelValue(value: ReportCell, format: ReportColumn['format']) {
  if (value == null || value === '') return null
  if (format === 'datetime' && typeof value === 'string') {
    const date = new Date(value)
    return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 60000) : value
  }
  return value
}

const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } })
const thin = { style: 'thin' as const, color: { argb: BORDER } }
const box = { top: thin, left: thin, bottom: thin, right: thin }

function sheetName(name: string, used: Set<string>) {
  let base = name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Datos'
  let candidate = base
  for (let index = 2; used.has(candidate.toLowerCase()); index++) candidate = `${base.slice(0, 28)} ${index}`
  used.add(candidate.toLowerCase())
  return candidate
}

export async function buildExcel(report: ReportDocument): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'SenseWork'
  workbook.created = new Date()
  const used = new Set<string>()

  // ── Resumen: título, datos, KPI y gráficas ──
  const summary = workbook.addWorksheet(sheetName('Resumen', used), { views: [{ showGridLines: false }] })
  summary.columns = Array.from({ length: 8 }, () => ({ width: 16 }))
  summary.mergeCells('A1:H1')
  Object.assign(summary.getCell('A1'), { value: `SenseWork · ${report.title}` })
  summary.getCell('A1').font = { bold: true, size: 18, color: { argb: 'FFFFFFFF' } }
  summary.getCell('A1').fill = fill(NAVY)
  summary.getCell('A1').alignment = { vertical: 'middle', indent: 1 }
  summary.getRow(1).height = 34
  summary.mergeCells('A2:H2')
  summary.getCell('A2').value = report.subtitle
  summary.getCell('A2').font = { italic: true, color: { argb: MUTED } }
  let row = 4
  for (const [label, value] of report.meta) {
    summary.getCell(row, 1).value = label
    summary.getCell(row, 1).font = { color: { argb: MUTED } }
    summary.mergeCells(row, 2, row, 5)
    summary.getCell(row, 2).value = value
    summary.getCell(row, 2).font = { bold: true, color: { argb: NAVY } }
    row++
  }
  row++
  // KPI: dos columnas por tarjeta, cuatro tarjetas por fila
  report.kpis.forEach((kpi, index) => {
    const column = 1 + (index % 4) * 2
    if (index && index % 4 === 0) row += 4
    const tone = tones[kpi.tone ?? 'neutral']
    for (let offset = 0; offset < 3; offset++) {
      summary.mergeCells(row + offset, column, row + offset, column + 1)
      const cell = summary.getCell(row + offset, column)
      cell.fill = fill(tone.fill)
      cell.border = { left: thin, right: thin, top: offset === 0 ? thin : undefined, bottom: offset === 2 ? thin : undefined }
      cell.alignment = { indent: 1, vertical: 'middle', wrapText: true }
    }
    summary.getCell(row, column).value = kpi.label
    summary.getCell(row, column).font = { size: 9, color: { argb: MUTED } }
    summary.getCell(row + 1, column).value = kpi.value
    summary.getCell(row + 1, column).font = { bold: true, size: 16, color: { argb: tone.text } }
    summary.getCell(row + 2, column).value = kpi.detail ?? ''
    summary.getCell(row + 2, column).font = { size: 8, color: { argb: MUTED } }
  })
  if (report.kpis.length) row += 4

  // Gráficas y textos, en el orden del reporte
  const charts = report.sections.filter(section => section.kind === 'chart')
  for (const chart of charts) {
    summary.getCell(row, 1).value = chart.title
    summary.getCell(row, 1).font = { bold: true, size: 12, color: { argb: NAVY } }
    row++
    const imageId = workbook.addImage({ base64: chart.image, extension: 'png' })
    const width = 880
    const height = Math.round(width * chart.height / chart.width)
    summary.addImage(imageId, { tl: { col: 0, row: row - 1 }, ext: { width, height } })
    row += Math.ceil(height / 20) + 1
    if (chart.note) { summary.getCell(row, 1).value = chart.note; summary.getCell(row, 1).font = { size: 9, color: { argb: MUTED } }; row += 2 }
  }
  for (const section of report.sections) {
    if (section.kind !== 'text') continue
    if (section.title) { summary.getCell(row, 1).value = section.title; summary.getCell(row, 1).font = { bold: true, size: 12, color: { argb: NAVY } }; row++ }
    for (const line of section.lines) {
      summary.mergeCells(row, 1, row, 8)
      summary.getCell(row, 1).value = `•  ${line}`
      summary.getCell(row, 1).alignment = { wrapText: true, vertical: 'top' }
      summary.getRow(row).height = Math.max(16, Math.ceil(line.length / 110) * 15)
      row++
    }
    row++
  }
  summary.getCell(row + 1, 1).value = `SenseWork · ${report.generatedLabel}`
  summary.getCell(row + 1, 1).font = { size: 8, color: { argb: MUTED } }

  // ── Una hoja por tabla ──
  const addTable = (table: ReportTable) => {
    const sheet = workbook.addWorksheet(sheetName(table.sheet ?? table.title, used), { views: [{ state: 'frozen', ySplit: 3, showGridLines: false }] })
    sheet.columns = table.columns.map(column => ({ key: column.key, width: column.width ?? Math.max(12, column.header.length + 4) }))
    sheet.mergeCells(1, 1, 1, table.columns.length)
    sheet.getCell(1, 1).value = table.title
    sheet.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } }
    sheet.getCell(1, 1).fill = fill(NAVY)
    sheet.getRow(1).height = 26
    sheet.getCell(1, 1).alignment = { vertical: 'middle', indent: 1 }
    if (table.note) { sheet.mergeCells(2, 1, 2, table.columns.length); sheet.getCell(2, 1).value = table.note; sheet.getCell(2, 1).font = { italic: true, size: 9, color: { argb: MUTED } } }
    const header = sheet.getRow(3)
    table.columns.forEach((column, index) => {
      const cell = header.getCell(index + 1)
      cell.value = column.header
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = fill(BLUE)
      cell.border = box
      cell.alignment = { vertical: 'middle', wrapText: true }
    })
    header.height = 22
    table.rows.forEach((data, rowIndex) => {
      const excelRow = sheet.getRow(4 + rowIndex)
      table.columns.forEach((column, index) => {
        const cell = excelRow.getCell(index + 1)
        cell.value = excelValue(data[column.key], column.format)
        if (column.format && numberFormats[column.format]) cell.numFmt = numberFormats[column.format]!
        cell.border = box
        const tone = table.toneOf?.(data, column.key)
        if (tone && tone !== 'neutral') { cell.fill = fill(tones[tone].fill); cell.font = { bold: true, color: { argb: tones[tone].text } } }
        else if (rowIndex % 2 === 1) cell.fill = fill(ZEBRA)
      })
    })
    if (table.rows.length) sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + table.rows.length, column: table.columns.length } }
  }
  for (const section of report.sections) if (section.kind === 'table') addTable(section)
  for (const table of report.dataTables ?? []) addTable(table)

  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
