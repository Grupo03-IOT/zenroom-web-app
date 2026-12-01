import type { Reading, Room } from '../../contexts/monitoring/domain/models'
import type { Threshold } from '../../contexts/alerting/domain/models'
import { localeTag, tr } from '../../shared/i18n/i18n'
import { barChart, lineChart } from '../../shared/reports/charts'
import { fileDate } from '../../shared/reports/download'
import type { ReportDocument, ReportRow, ReportSection, ReportTone } from '../../shared/reports/types'

interface Series { room: Room; readings: Reading[] }
type Metric = 'laeq' | 'temp_c' | 'rh_pct'

interface Day { date: string; noise: number | null; temp: number | null; rh: number | null }

const pct = (part: number, total: number) => total ? 100 * part / total : null

/** Promedios diarios en la zona del local; el ruido se promedia por energía. */
function daily(readings: Reading[], timezone: string): Day[] {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const days = new Map<string, { e: number; en: number; t: number; tn: number; h: number; hn: number }>()
  for (const reading of readings) {
    const date = format.format(new Date(reading.ts))
    const w = reading.periodS > 0 ? reading.periodS : 60
    const day = days.get(date) ?? { e: 0, en: 0, t: 0, tn: 0, h: 0, hn: 0 }
    const laeq = reading.acoustic?.laeq, temp = reading.climate?.tempC, rh = reading.climate?.rhPct
    if (laeq != null) { day.e += 10 ** (laeq / 10) * w; day.en += w }
    if (temp != null) { day.t += temp * w; day.tn += w }
    if (rh != null) { day.h += rh * w; day.hn += w }
    days.set(date, day)
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => ({
    date, noise: d.en ? 10 * Math.log10(d.e / d.en) : null, temp: d.tn ? d.t / d.tn : null, rh: d.hn ? d.h / d.hn : null,
  }))
}

function average(values: (number | undefined)[]) {
  const valid = values.filter((value): value is number => value != null && Number.isFinite(value))
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null
}

function energyAverage(values: (number | undefined)[]) {
  const valid = values.filter((value): value is number => value != null && Number.isFinite(value))
  return valid.length ? 10 * Math.log10(valid.reduce((sum, value) => sum + 10 ** (value / 10), 0) / valid.length) : null
}

const toneForPct = (value: number | null | undefined): ReportTone | undefined =>
  value == null ? undefined : value >= 25 ? 'bad' : value >= 10 ? 'warn' : 'good'

export async function historicalReport(input: { series: Series[]; thresholds: Map<string, Threshold[]>; from: string; to: string; siteName: string; timezone: string }): Promise<ReportDocument> {
  const locale = localeTag()
  const dayLabel = (date: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
  const limitOf = (room: Room, metric: Metric) => (input.thresholds.get(room.roomTypeId ?? '') ?? []).find(item => item.metric === metric && item.enabled)?.warnValue ?? null

  const summary: ReportRow[] = []
  const allRows: ReportRow[] = []
  let totalMinutes = 0
  for (const { room, readings } of input.series) {
    const limits = { noise: limitOf(room, 'laeq'), temp: limitOf(room, 'temp_c'), rh: limitOf(room, 'rh_pct') }
    let minutes = 0, noiseAbove = 0, noiseSeen = 0, tempAbove = 0, tempSeen = 0, rhAbove = 0, rhSeen = 0
    for (const reading of readings) {
      const m = (reading.periodS || 60) / 60
      minutes += m
      const laeq = reading.acoustic?.laeq, temp = reading.climate?.tempC, rh = reading.climate?.rhPct
      if (laeq != null && limits.noise != null) { noiseSeen += m; if (laeq > limits.noise) noiseAbove += m }
      if (temp != null && limits.temp != null) { tempSeen += m; if (temp > limits.temp) tempAbove += m }
      if (rh != null && limits.rh != null) { rhSeen += m; if (rh > limits.rh) rhAbove += m }
      allRows.push({
        room: room.displayName, ts: reading.ts, noise: laeq ?? null, temp: temp ?? null, rh: rh ?? null,
        occupied: reading.occupancy?.occupiedPct ?? null, ppd: reading.comfort?.ppd ?? null,
        noiseAbove: laeq == null || limits.noise == null ? null : laeq > limits.noise ? tr('Yes') : tr('No'),
        tempAbove: temp == null || limits.temp == null ? null : temp > limits.temp ? tr('Yes') : tr('No'),
      })
    }
    totalMinutes += minutes
    const temps = readings.map(item => item.climate?.tempC)
    summary.push({
      room: room.displayName, minutes: Math.round(minutes),
      noise: energyAverage(readings.map(item => item.acoustic?.laeq)),
      temp: average(temps), tempMax: temps.reduce<number | null>((max, v) => v == null ? max : max == null || v > max ? v : max, null),
      rh: average(readings.map(item => item.climate?.rhPct)),
      noisePct: pct(noiseAbove, noiseSeen), tempPct: pct(tempAbove, tempSeen), rhPct: pct(rhAbove, rhSeen),
      noiseLimit: limits.noise, tempLimit: limits.temp, rhLimit: limits.rh,
    })
  }

  // Ejes diarios comunes a todas las salas
  const perRoom = input.series.map(({ room, readings }) => ({ room, days: daily(readings, input.timezone) }))
  const dates = [...new Set(perRoom.flatMap(item => item.days.map(day => day.date)))].sort()
  const seriesOf = (key: 'noise' | 'temp' | 'rh') => perRoom.map(({ room, days }) => ({
    label: room.displayName, data: dates.map(date => { const value = days.find(day => day.date === date)?.[key]; return value == null ? null : Math.round(value * 10) / 10 }),
  }))
  const single = input.series.length === 1 ? input.series[0].room : null
  const sections: ReportSection[] = []
  if (dates.length) {
    sections.push({ kind: 'chart', ...await lineChart(tr('Temperature · daily average'), dates.map(dayLabel), seriesOf('temp'), { yTitle: '°C', threshold: single ? limitOf(single, 'temp_c') : null, thresholdLabel: tr('Threshold') }) })
    sections.push({ kind: 'chart', ...await lineChart(tr('Humidity · daily average'), dates.map(dayLabel), seriesOf('rh'), { yTitle: '%', threshold: single ? limitOf(single, 'rh_pct') : null, thresholdLabel: tr('Threshold') }) })
    sections.push({ kind: 'chart', ...await lineChart(tr('Noise · daily average'), dates.map(dayLabel), seriesOf('noise'), { yTitle: 'dB(A)', threshold: single ? limitOf(single, 'laeq') : null, thresholdLabel: tr('Threshold') }) })
  }
  if (summary.some(row => row.noisePct != null || row.tempPct != null || row.rhPct != null)) {
    sections.push({ kind: 'chart', ...await barChart(tr('Time above the warning threshold'), summary.map(row => String(row.room)), [
      { label: tr('Noise'), data: summary.map(row => row.noisePct == null ? null : Math.round(Number(row.noisePct) * 10) / 10) },
      { label: tr('Temperature'), data: summary.map(row => row.tempPct == null ? null : Math.round(Number(row.tempPct) * 10) / 10) },
      { label: tr('Humidity'), data: summary.map(row => row.rhPct == null ? null : Math.round(Number(row.rhPct) * 10) / 10) },
    ], { yTitle: '%', yMax: 100, note: tr('Percentage of the measured time above each warning threshold. Rooms without a threshold have no bar.') }) })
  }
  sections.push({
    kind: 'table', title: tr('Summary by room'), sheet: tr('Summary by room'),
    columns: [
      { header: tr('Room'), key: 'room', width: 22 }, { header: tr('Minutes'), key: 'minutes', format: 'int', width: 11 },
      { header: tr('Noise dB(A)'), key: 'noise', format: 'dec1', width: 12 }, { header: tr('Avg. °C'), key: 'temp', format: 'dec1', width: 11 },
      { header: tr('Max. °C'), key: 'tempMax', format: 'dec1', width: 11 }, { header: tr('Avg. RH %'), key: 'rh', format: 'dec1', width: 12 },
      { header: tr('% noise above'), key: 'noisePct', format: 'pct', width: 14 }, { header: tr('% temp. above'), key: 'tempPct', format: 'pct', width: 14 },
      { header: tr('% humidity above'), key: 'rhPct', format: 'pct', width: 15 },
    ],
    rows: summary,
    toneOf: (row, key) => key.endsWith('Pct') ? toneForPct(row[key] as number | null) : undefined,
    note: tr('Green: under 10 % of the time above the threshold · Yellow: 10 to 25 % · Red: 25 % or more.'),
  })

  const worstNoise = Math.max(0, ...summary.map(row => Number(row.noisePct ?? 0)))
  const worstTemp = Math.max(0, ...summary.map(row => Number(row.tempPct ?? 0)))
  const fmt = (value: number | null, digits = 1) => value == null ? '—' : new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)
  return {
    fileName: `sensework-historico-${input.from}-${input.to}`,
    title: tr('Historical report'),
    subtitle: `${input.siteName} · ${input.from} — ${input.to}`,
    meta: [[tr('Site'), input.siteName], [tr('Period'), `${input.from} — ${input.to}`], [tr('Rooms'), String(input.series.length)], [tr('Generated'), new Date().toLocaleString(locale)]],
    kpis: [
      { label: tr('Rooms'), value: String(input.series.length) },
      { label: tr('Measured time'), value: `${fmt(totalMinutes / 60, 0)} h`, detail: `${fmt(totalMinutes, 0)} min` },
      { label: tr('Average temperature'), value: `${fmt(average(input.series.flatMap(s => s.readings.map(r => r.climate?.tempC))))} °C` },
      { label: tr('Worst time above threshold'), value: `${fmt(Math.max(worstNoise, worstTemp))} %`, detail: worstNoise >= worstTemp ? tr('Noise') : tr('Temperature'), tone: toneForPct(Math.max(worstNoise, worstTemp)) },
    ],
    sections,
    dataTables: [{
      title: tr('Readings'), sheet: tr('Readings'),
      columns: [
        { header: tr('Room'), key: 'room', width: 22 }, { header: tr('Date and time'), key: 'ts', format: 'datetime', width: 18 },
        { header: tr('Noise dB(A)'), key: 'noise', format: 'dec1' }, { header: '°C', key: 'temp', format: 'dec1', width: 9 },
        { header: tr('RH %'), key: 'rh', format: 'dec1', width: 9 }, { header: tr('Occupied %'), key: 'occupied', format: 'dec1' },
        { header: 'PPD %', key: 'ppd', format: 'dec1', width: 9 }, { header: tr('Noise above threshold'), key: 'noiseAbove', width: 16 },
        { header: tr('Temp. above threshold'), key: 'tempAbove', width: 16 },
      ],
      rows: allRows,
      toneOf: (row, key) => (key === 'noiseAbove' || key === 'tempAbove') && row[key] === tr('Yes') ? 'bad' : undefined,
    }],
    generatedLabel: `${tr('Generated')} ${new Date().toLocaleString(locale)} · ${fileDate()}`,
    pageLabel: tr('Page'),
  }
}
