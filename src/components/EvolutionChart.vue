<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CategoryScale, Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip,
} from 'chart.js'
import { analysisName, formatAverage, formatDay, formatShortDay } from '@/domain/format'
import type { EvolutionPoint } from '@/domain/stats'

Chart.register(CategoryScale, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip)

const props = defineProps<{ points: EvolutionPoint[]; scale: number }>()
const canvas = ref<HTMLCanvasElement | null>(null)
let chart: Chart<'line'> | null = null
let observer: MutationObserver | null = null

const summary = computed(() => {
  const first = props.points[0]
  const last = props.points.at(-1)
  if (!first || !last) return 'Aucune moyenne à afficher'
  return `Évolution de ta moyenne sur ${props.points.length} analyses : de ${formatAverage(first.average)} le ${formatDay(first.analysis.date)} à ${formatAverage(last.average)} le ${formatDay(last.analysis.date)}, sur ${props.scale}.`
})

function render() {
  chart?.destroy()
  chart = null
  if (!canvas.value) return
  const style = getComputedStyle(document.documentElement)
  const color = (name: string) => style.getPropertyValue(name).trim()
  const accent = color('--c-accent')
  const muted = color('--c-muted')
  const points = props.points
  const font = { family: "'Figtree Variable', system-ui, sans-serif", size: 12 }

  chart = new Chart<'line'>(canvas.value, {
    type: 'line',
    data: {
      labels: points.map((p) => formatShortDay(p.analysis.date)),
      datasets: [
        {
          data: points.map((p) => p.average),
          borderColor: accent,
          borderWidth: 2,
          backgroundColor: `${accent}1a`, // jeton hexadécimal + alpha 10 %
          fill: 'origin',
          tension: 0.25,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: accent,
          pointBorderColor: color('--c-surface'),
          pointBorderWidth: 2,
        },
        {
          data: points.map(() => props.scale / 2),
          borderColor: muted,
          borderWidth: 1,
          borderDash: [5, 5],
          pointRadius: 0,
          pointHoverRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: muted, font, maxRotation: 0, autoSkipPadding: 16 },
        },
        y: {
          min: 0,
          max: props.scale,
          grid: { color: color('--c-line') },
          border: { display: false },
          ticks: { color: muted, font, stepSize: props.scale / 4 },
        },
      },
      plugins: {
        tooltip: {
          displayColors: false,
          backgroundColor: color('--c-strong'),
          titleColor: color('--c-onstrong'),
          bodyColor: color('--c-onstrong'),
          titleFont: font,
          bodyFont: font,
          padding: 10,
          filter: (item) => item.datasetIndex === 0,
          callbacks: {
            title: (items) => {
              const point = points[items[0]?.dataIndex ?? -1]
              return point ? analysisName(point.analysis) : ''
            },
            label: (item) => {
              const point = points[item.dataIndex]
              return point
                ? [`Moyenne : ${formatAverage(point.average)} / ${props.scale}`, formatDay(point.analysis.date)]
                : ''
            },
          },
        },
      },
    },
  })
}

onMounted(() => {
  render()
  observer = new MutationObserver(render)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
watch(() => [props.points, props.scale], render)
onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.destroy()
  chart = null
})
</script>

<template>
  <figure class="min-w-0">
    <div class="relative h-64 w-full min-w-0 sm:h-72">
      <canvas ref="canvas" role="img" :aria-label="summary" />
    </div>
    <figcaption class="mt-3 flex items-center gap-2 text-sm text-muted">
      <span class="w-6 shrink-0 border-t border-dashed border-muted" aria-hidden="true" />
      Ligne pointillée : moyenne {{ scale / 2 }}/{{ scale }}
    </figcaption>
  </figure>
</template>
