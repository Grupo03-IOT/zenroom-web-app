import type { DailyTrend } from '../../contexts/insights/domain/dailyTrends'
import { localeTag, tr } from '../../shared/i18n/i18n'
import { lineChart } from '../../shared/reports/charts'
import { fileDate } from '../../shared/reports/download'
import type { ReportDocument, ReportRow, ReportSection, ReportTone } from '../../shared/reports/types'

export interface InsightsReportInput {
  roomName: string
  siteName: string
  month: string
  trends: DailyTrend[]
  noiseThreshold: number | null
  temperatureThreshold: number | null
  indoorOutdoor: number | null
  noiseOccupancy: number | null
  coveragePct: number | null
  minutes: number | null
  reliable: boolean
  findings: string[]
  evidence: { label: string; verdict: string; value: string; samples: number }[]
  comparison: { room: string; status: string; tone: ReportTone; p90: number | null }[]
}

export async function insightsReport(input: InsightsReportInput): Promise<ReportDocument> {
  const locale = localeTag()
  const fmt = (value: number | null | undefined, digits = 2) => value == null || !Number.isFinite(value) ? '—' : new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  const labels = input.trends.map(point => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${point.date}T12:00:00Z`)))
  const round = (value: number | null) => value == null ? null : Math.round(value * 10) / 10
  const sections: ReportSection[] = []
  if (input.trends.length) {
    sections.push({ kind: 'chart', ...await lineChart(tr('Noise · daily average dB(A)'), labels, [{ label: tr('Noise'), data: input.trends.map(p => round(p.noise)) }], { yTitle: 'dB(A)', threshold: input.noiseThreshold, thresholdLabel: tr('Threshold') }) })
    sections.push({ kind: 'chart', ...await lineChart(tr('Temperature · daily average °C'), labels, [{ label: tr('Temperature'), data: input.trends.map(p => round(p.temperature)), color: '#e08e0b' }], { yTitle: '°C', threshold: input.temperatureThreshold, thresholdLabel: tr('Threshold') }) })
    sections.push({ kind: 'chart', ...await lineChart(tr('Presence · daily average %'), labels, [{ label: tr('Presence'), data: input.trends.map(p => round(p.presence)), color: '#1e7a3a' }], { yTitle: '%', yMin: 0, yMax: 100 }) })
  }
  sections.push({ kind: 'text', title: tr('Findings'), lines: input.findings.length ? input.findings : [tr('No notable findings for this period.')] })
  sections.push({
    kind: 'table', title: tr('Evidence by result'), sheet: tr('Evidence'),
    columns: [{ header: tr('Result'), key: 'label', width: 30 }, { header: tr('Verdict'), key: 'verdict', width: 26 }, { header: tr('Value'), key: 'value', width: 26 }, { header: tr('Samples'), key: 'samples', format: 'int', width: 11 }],
    rows: input.evidence as unknown as ReportRow[],
  })
  if (input.comparison.length) {
    const tones = new Map(input.comparison.map(item => [item.room, item.tone]))
    sections.push({
      kind: 'table', title: tr('Room comparison'), sheet: tr('Comparison'),
      columns: [{ header: tr('Room'), key: 'room', width: 24 }, { header: tr('Status'), key: 'status', width: 18 }, { header: 'P90 dB(A)', key: 'p90', format: 'dec1', width: 12 }],
      rows: input.comparison as unknown as ReportRow[],
      toneOf: (row, key) => key === 'status' ? tones.get(String(row.room)) : undefined,
    })
  }
  sections.push({
    kind: 'table', title: tr('Daily averages'), sheet: tr('Daily averages'),
    columns: [{ header: tr('Date'), key: 'date', width: 13 }, { header: tr('Noise dB(A)'), key: 'noise', format: 'dec1' }, { header: '°C', key: 'temperature', format: 'dec1', width: 9 }, { header: tr('Presence %'), key: 'presence', format: 'dec1' }, { header: tr('Samples'), key: 'samples', format: 'int', width: 11 }],
    rows: input.trends.map(point => ({ ...point })) as unknown as ReportRow[],
    toneOf: (row, key) => {
      if (key === 'noise' && input.noiseThreshold != null && row.noise != null) return Number(row.noise) > input.noiseThreshold ? 'bad' : 'good'
      if (key === 'temperature' && input.temperatureThreshold != null && row.temperature != null) return Number(row.temperature) > input.temperatureThreshold ? 'bad' : 'good'
      return undefined
    },
    pdfLimit: 31,
  })
  return {
    fileName: `sensework-analisis-${input.roomName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${input.month}`,
    title: tr('Room analysis'),
    subtitle: `${input.roomName} · ${input.month}`,
    meta: [[tr('Site'), input.siteName], [tr('Room'), input.roomName], [tr('Period'), input.month], [tr('Generated'), new Date().toLocaleString(locale)]],
    kpis: [
      { label: tr('Indoor vs outdoor (r)'), value: fmt(input.indoorOutdoor) },
      { label: tr('Noise vs occupied time (r)'), value: fmt(input.noiseOccupancy) },
      { label: tr('Coverage'), value: `${fmt(input.coveragePct, 1)} %`, detail: input.minutes == null ? undefined : `${fmt(input.minutes, 0)} min`, tone: input.coveragePct == null ? undefined : input.coveragePct >= 80 ? 'good' : input.coveragePct >= 50 ? 'warn' : 'bad' },
      { label: tr('Reliability'), value: tr(input.reliable ? 'Reliable' : 'Insufficient'), tone: input.reliable ? 'good' : 'warn' },
    ],
    sections,
    generatedLabel: `${tr('Generated')} ${new Date().toLocaleString(locale)} · ${fileDate()}`,
    pageLabel: tr('Page'),
  }
}
