/** Tono de un valor: colorea KPI y celdas igual en el PDF y en el Excel. */
export type ReportTone = 'good' | 'warn' | 'bad' | 'neutral'

export interface ReportKpi { label: string; value: string; detail?: string; tone?: ReportTone }

export interface ReportColumn {
  header: string
  key: string
  /** Ancho relativo (Excel en caracteres; PDF lo reparte). */
  width?: number
  format?: 'text' | 'int' | 'dec1' | 'dec2' | 'pct' | 'datetime'
}

export type ReportCell = string | number | null | undefined
export type ReportRow = Record<string, ReportCell>

export interface ReportTable {
  title: string
  /** Nombre de la hoja de Excel (máx. 31 caracteres). */
  sheet?: string
  columns: ReportColumn[]
  rows: ReportRow[]
  /** Color de una celda según su valor (por ejemplo, rojo si supera el umbral). */
  toneOf?: (row: ReportRow, key: string) => ReportTone | undefined
  /** En el PDF se muestran como mucho estas filas; el Excel lleva todas. */
  pdfLimit?: number
  note?: string
}

export interface ReportChart { title: string; image: string; width: number; height: number; note?: string }

export type ReportSection =
  | ({ kind: 'chart' } & ReportChart)
  | ({ kind: 'table' } & ReportTable)
  | { kind: 'text'; title?: string; lines: string[] }

export interface ReportDocument {
  /** Sin extensión. */
  fileName: string
  title: string
  subtitle: string
  meta: [string, string][]
  kpis: ReportKpi[]
  sections: ReportSection[]
  /** Solo Excel: hojas extra de datos (por ejemplo, todas las lecturas). */
  dataTables?: ReportTable[]
  generatedLabel: string
  pageLabel: string
}
