import type { ReportDocument } from './types'

export type ReportFormat = 'pdf' | 'xlsx'

/** Arma el archivo (PDF o Excel) y lo descarga. Las bibliotecas se cargan solo aquí. */
export async function downloadReport(report: ReportDocument, format: ReportFormat, locale: string) {
  const blob = format === 'pdf'
    ? await (await import('./pdf')).buildPdf(report, locale)
    : await (await import('./excel')).buildExcel(report)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${report.fileName}.${format}`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}

/** Fecha de hoy para el nombre del archivo: 2026-12-01. */
export function fileDate(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
