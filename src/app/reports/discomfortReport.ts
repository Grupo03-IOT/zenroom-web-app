import type { DiscomfortReport } from '../../contexts/monitoring/domain/discomfort'
import { categoryLabel, discrepancyReasonLabel } from '../../contexts/monitoring/domain/discomfort'
import type { Room } from '../../contexts/monitoring/domain/models'
import { localeTag, tr } from '../../shared/i18n/i18n'
import { barChart, brand } from '../../shared/reports/charts'
import { fileDate } from '../../shared/reports/download'
import type { ReportDocument, ReportRow, ReportSection } from '../../shared/reports/types'

const categoryColors: Record<string, string> = { NOISE: brand.blue, WARM: '#e08e0b', COLD: '#16a085' }

export async function discomfortReport(input: { reports: DiscomfortReport[]; rooms: Room[]; from: string; to: string; siteName: string; timezone: string; filters: string }): Promise<ReportDocument> {
  const locale = localeTag()
  const nameOf = (roomId: string, code: string) => input.rooms.find(room => room.id === roomId)?.displayName ?? code
  const count = (category?: string) => input.reports.filter(report => !category || report.category === category).length
  const discrepancies = input.reports.filter(report => report.discrepancy).length

  // Reportes por sala y motivo
  const roomIds = [...new Set(input.reports.map(report => report.roomId))]
  const byRoom = roomIds.map(roomId => {
    const items = input.reports.filter(report => report.roomId === roomId)
    return { roomId, name: nameOf(roomId, items[0]?.roomCode ?? ''), NOISE: items.filter(r => r.category === 'NOISE').length, WARM: items.filter(r => r.category === 'WARM').length, COLD: items.filter(r => r.category === 'COLD').length, total: items.length, discrepancies: items.filter(r => r.discrepancy).length }
  }).sort((a, b) => b.total - a.total)

  // Reportes por día en la zona del local
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: input.timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const perDay = new Map<string, number>()
  for (const report of input.reports) { const day = format.format(new Date(report.createdAt)); perDay.set(day, (perDay.get(day) ?? 0) + 1) }
  const days = [...perDay.keys()].sort()
  const dayLabel = (date: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

  const sections: ReportSection[] = []
  if (byRoom.length) {
    sections.push({ kind: 'chart', ...await barChart(tr('Reports by room and reason'), byRoom.map(item => item.name), (['NOISE', 'WARM', 'COLD'] as const).map(category => ({
      label: tr(categoryLabel(category)), data: byRoom.map(item => item[category]), color: categoryColors[category],
    })), { yTitle: tr('Reports'), stacked: true }) })
  }
  if (days.length > 1) {
    sections.push({ kind: 'chart', ...await barChart(tr('Reports per day'), days.map(dayLabel), [{ label: tr('Reports'), data: days.map(day => perDay.get(day) ?? 0) }], { yTitle: tr('Reports') }) })
  }
  sections.push({
    kind: 'table', title: tr('Reports by room'), sheet: tr('By room'),
    columns: [
      { header: tr('Room'), key: 'name', width: 22 }, { header: tr('Too noisy'), key: 'NOISE', format: 'int', width: 14 },
      { header: tr('Too warm'), key: 'WARM', format: 'int', width: 14 }, { header: tr('Too cold'), key: 'COLD', format: 'int', width: 14 },
      { header: tr('Total'), key: 'total', format: 'int', width: 10 }, { header: tr('Discrepancies'), key: 'discrepancies', format: 'int', width: 14 },
    ],
    rows: byRoom as unknown as ReportRow[],
    toneOf: (row, key) => key === 'discrepancies' && Number(row[key]) > 0 ? 'warn' : undefined,
  })
  const rows: ReportRow[] = input.reports.map(report => ({
    room: nameOf(report.roomId, report.roomCode), reason: tr(categoryLabel(report.category)), comment: report.comment ?? '', sent: report.createdAt,
    noise: report.reading?.laeq ?? null, temp: report.reading?.tempC ?? null, rh: report.reading?.rhPct ?? null, occupied: report.reading?.occupiedPct ?? null,
    discrepancy: report.discrepancy ? tr(discrepancyReasonLabel(report.discrepancyReason ?? '')) : '',
  }))
  sections.push({
    kind: 'table', title: tr('Discomfort reports'), sheet: tr('Reports'),
    columns: [
      { header: tr('Room'), key: 'room', width: 18 }, { header: tr('Reason'), key: 'reason', width: 16 }, { header: tr('Comment'), key: 'comment', width: 32 },
      { header: tr('Sent'), key: 'sent', format: 'datetime', width: 17 }, { header: 'dB(A)', key: 'noise', format: 'dec1', width: 9 },
      { header: '°C', key: 'temp', format: 'dec1', width: 8 }, { header: tr('RH %'), key: 'rh', format: 'dec1', width: 8 },
      { header: tr('Discrepancy'), key: 'discrepancy', width: 30 },
    ],
    rows,
    toneOf: (row, key) => key === 'discrepancy' && row[key] ? 'warn' : undefined,
    pdfLimit: 60,
    note: tr('Discrepancy: the reading at that moment was within the threshold even though the member reported discomfort.'),
  })

  return {
    fileName: `sensework-reportes-incomodidad-${input.from}-${input.to}`,
    title: tr('Discomfort reports'),
    subtitle: `${input.siteName} · ${input.from} — ${input.to}`,
    meta: [[tr('Site'), input.siteName], [tr('Period'), `${input.from} — ${input.to}`], [tr('Filters'), input.filters], [tr('Generated'), new Date().toLocaleString(locale)]],
    kpis: [
      { label: tr('Reports'), value: String(input.reports.length) },
      { label: tr('Too noisy'), value: String(count('NOISE')) },
      { label: tr('Too warm / too cold'), value: `${count('WARM')} / ${count('COLD')}` },
      { label: tr('Discrepancies'), value: String(discrepancies), detail: tr('Reading within the threshold'), tone: discrepancies ? 'warn' : 'good' },
    ],
    sections,
    generatedLabel: `${tr('Generated')} ${new Date().toLocaleString(locale)} · ${fileDate()}`,
    pageLabel: tr('Page'),
  }
}
