import type { ReportChart } from './types'

/** Colores de la marca, en el orden en que se asignan a las series. */
export const seriesColors = ['#2e86c1', '#e08e0b', '#1e7a3a', '#8e44ad', '#c0392b', '#16a085', '#5d6d7e', '#d35400']
export const brand = { blue: '#2e86c1', navy: '#0f2a3d', muted: '#5c7080', grid: '#e6ecf1', red: '#b3261e', green: '#1e7a3a', amber: '#d99a00' }

export interface ChartSeries { label: string; data: (number | null)[]; color?: string }

const WIDTH = 1200
const HEIGHT = 520

async function chartjs() {
  const mod = await import('chart.js')
  mod.Chart.register(
    mod.LineController, mod.BarController, mod.LineElement, mod.BarElement, mod.PointElement,
    mod.CategoryScale, mod.LinearScale, mod.Filler, mod.Legend, mod.Title, mod.Tooltip,
  )
  return mod.Chart
}

/** Dibuja la gráfica en un canvas fuera de la página y la devuelve como PNG. */
async function render(title: string, config: unknown, note?: string): Promise<ReportChart> {
  const Chart = await chartjs()
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')!
  // Fondo blanco: el PNG transparente se ve gris en algunos visores de Excel.
  const background = { id: 'white-background', beforeDraw: (chart: { ctx: CanvasRenderingContext2D; width: number; height: number }) => {
    chart.ctx.save(); chart.ctx.fillStyle = '#ffffff'; chart.ctx.fillRect(0, 0, chart.width, chart.height); chart.ctx.restore()
  } }
  const chart = new Chart(context, { ...(config as object), plugins: [background] } as never)
  const image = canvas.toDataURL('image/png')
  chart.destroy()
  return { title, image, width: WIDTH, height: HEIGHT, note }
}

const baseOptions = (yTitle: string, yMin?: number, yMax?: number) => ({
  responsive: false,
  animation: false,
  devicePixelRatio: 1,
  layout: { padding: { top: 12, right: 24, bottom: 8, left: 8 } },
  plugins: {
    legend: { position: 'bottom', labels: { color: brand.navy, font: { size: 16 }, boxWidth: 18, padding: 18 } },
    title: { display: false },
  },
  scales: {
    x: { grid: { display: false }, ticks: { color: brand.muted, font: { size: 14 }, maxRotation: 0, autoSkipPadding: 18 } },
    y: { min: yMin, max: yMax, grid: { color: brand.grid }, ticks: { color: brand.muted, font: { size: 14 } },
      title: { display: !!yTitle, text: yTitle, color: brand.muted, font: { size: 15 } } },
  },
})

/** Líneas por serie con el umbral como línea roja discontinua. */
export function lineChart(title: string, labels: string[], series: ChartSeries[], options: { yTitle: string; threshold?: number | null; thresholdLabel?: string; yMin?: number; yMax?: number; note?: string }) {
  const single = series.length === 1
  const datasets: unknown[] = series.map((item, index) => {
    const color = item.color ?? seriesColors[index % seriesColors.length]
    return {
      label: item.label, data: item.data, borderColor: color, backgroundColor: single ? `${color}22` : color,
      fill: single, tension: 0.3, borderWidth: 3, pointRadius: labels.length > 40 ? 0 : 3, spanGaps: true,
    }
  })
  if (options.threshold != null) {
    datasets.push({
      label: options.thresholdLabel ?? 'Threshold', data: labels.map(() => options.threshold), borderColor: brand.red,
      borderDash: [10, 7], borderWidth: 2, pointRadius: 0, fill: false,
    })
  }
  return render(title, { type: 'line', data: { labels, datasets }, options: baseOptions(options.yTitle, options.yMin, options.yMax) }, options.note)
}

/** Barras agrupadas o apiladas por categoría. */
export function barChart(title: string, labels: string[], series: ChartSeries[], options: { yTitle: string; stacked?: boolean; horizontal?: boolean; yMax?: number; note?: string }) {
  const datasets = series.map((item, index) => ({
    label: item.label, data: item.data, backgroundColor: item.color ?? seriesColors[index % seriesColors.length],
    borderRadius: 6, maxBarThickness: 60,
  }))
  const base = baseOptions(options.yTitle, 0, options.yMax)
  const scales = options.horizontal
    ? { x: { ...base.scales.y, stacked: options.stacked }, y: { ...base.scales.x, stacked: options.stacked } }
    : { x: { ...base.scales.x, stacked: options.stacked }, y: { ...base.scales.y, stacked: options.stacked } }
  return render(title, {
    type: 'bar', data: { labels, datasets },
    options: { ...base, indexAxis: options.horizontal ? 'y' : 'x', scales, plugins: { ...base.plugins, legend: { ...base.plugins.legend, display: series.length > 1 } } },
  }, options.note)
}
