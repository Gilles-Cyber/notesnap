<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Camera } from '@lucide/vue'
import EvolutionChart from '@/components/EvolutionChart.vue'
import { analysisName, formatAverage, formatDelta, formatShortDay, plural } from '@/domain/format'
import {
  compareAnalyses, evolution, filterByRange, mean, RANGES, subjectStats, type RangeId,
} from '@/domain/stats'
import type { Analysis } from '@/domain/types'
import { useAnalysesStore } from '@/stores/analyses'
import { useSettingsStore } from '@/stores/settings'

const store = useAnalysesStore()
const settings = useSettingsStore()
const range = ref<RangeId>('all')

const filtered = computed(() => filterByRange(store.real, range.value, new Date()))
const points = computed(() => evolution(filtered.value, settings.scale))
const average = computed(() => mean(points.value.map((p) => p.average)))
const best = computed(() =>
  points.value.reduce<(typeof points.value)[number] | null>(
    (top, p) => (!top || p.average > top.average ? p : top), null,
  ),
)

const subjects = computed(() => subjectStats(filtered.value, settings.scale))
/** Les deux listes ne se recoupent jamais, même avec peu de matières. */
const groups = computed(() => {
  const all = subjects.value
  const topCount = Math.min(3, Math.ceil(all.length / 2))
  const lowCount = Math.min(3, all.length - topCount)
  return [
    { title: 'Meilleures matières', bar: 'bg-accent', items: all.slice(0, topCount) },
    { title: 'Matières à améliorer', bar: 'bg-gold', items: all.slice(all.length - lowCount).reverse() },
  ].filter((group) => group.items.length > 0)
})

const beforeId = ref('')
const afterId = ref('')
watch(
  () => store.real,
  (list) => {
    const has = (id: string) => list.some((a) => a.id === id)
    if (!has(afterId.value)) afterId.value = list[0]?.id ?? ''
    if (!has(beforeId.value)) beforeId.value = list[1]?.id ?? ''
  },
  { immediate: true },
)
const comparison = computed(() => {
  const before = store.get(beforeId.value)
  const after = store.get(afterId.value)
  return before && after && before.id !== after.id
    ? compareAnalyses(before, after, settings.scale)
    : null
})
const optionLabel = (a: Analysis) => `${analysisName(a)} (${formatShortDay(a.date)})`
const deltaText = (delta: number | null) => (delta === null ? '–' : formatDelta(delta))
const deltaClass = (delta: number | null) => {
  const text = deltaText(delta)
  return text === '–' || text === '=' ? 'text-muted' : (delta ?? 0) > 0 ? 'text-accent' : 'text-pen'
}
</script>

<template>
  <div class="space-y-8">
    <header>
      <h1 class="text-3xl">Statistiques</h1>
      <p class="mt-1 text-muted">Calculées à partir de tes analyses enregistrées. Les exemples sont exclus.</p>
    </header>

    <section v-if="!store.real.length" class="card px-6 py-12 text-center">
      <h2 class="text-xl">Pas encore de statistiques</h2>
      <p class="mx-auto mt-2 max-w-sm text-muted">Enregistre une première analyse pour voir tes matières fortes, puis une deuxième pour suivre ta progression.</p>
      <RouterLink :to="{ name: 'import' }" class="btn-gold mt-6">
        <Camera class="size-5" aria-hidden="true" /> Scanner un bulletin
      </RouterLink>
    </section>

    <template v-else>
      <div role="group" aria-label="Période affichée" class="flex flex-wrap gap-2">
        <button
          v-for="r in RANGES"
          :key="r.id"
          type="button"
          :aria-pressed="range === r.id"
          class="min-h-11 rounded-lg border px-4 text-sm font-semibold transition-colors"
          :class="range === r.id ? 'border-transparent bg-strong text-onstrong' : 'border-line bg-surface hover:bg-soft'"
          @click="range = r.id"
        >
          {{ r.label }}
        </button>
      </div>

      <section v-if="!points.length" class="card px-6 py-10 text-center" role="status">
        <h2 class="text-xl">Aucune note sur cette période</h2>
        <p class="mt-2 text-muted">Choisis une période plus longue pour retrouver tes analyses.</p>
        <button v-if="range !== 'all'" type="button" class="btn-outline mt-5" @click="range = 'all'">Tout afficher</button>
      </section>

      <template v-else>
        <section class="card min-w-0 p-5 sm:p-6">
          <h2 class="text-xl">Évolution de ta moyenne</h2>
          <dl class="mt-4 mb-6 flex flex-wrap gap-x-10 gap-y-4">
            <div>
              <dt class="text-sm text-muted">Moyenne de la période</dt>
              <dd class="font-display text-4xl font-semibold tabular-nums">{{ formatAverage(average) }}<span class="text-lg text-muted"> / {{ settings.scale }}</span></dd>
            </div>
            <div v-if="best" class="min-w-0">
              <dt class="text-sm text-muted">Meilleure moyenne</dt>
              <dd class="min-w-0">
                <span class="font-display text-2xl font-semibold tabular-nums">{{ formatAverage(best.average) }}</span>
                <span class="block truncate text-sm text-muted">{{ analysisName(best.analysis) }}</span>
              </dd>
            </div>
          </dl>
          <EvolutionChart v-if="points.length > 1" :points="points" :scale="settings.scale" />
          <p v-else class="rounded-xl bg-soft p-4 text-muted">
            Une seule analyse sur cette période : il en faut au moins deux pour tracer une courbe.
          </p>
        </section>

        <div class="grid gap-8 md:grid-cols-2">
          <section v-for="group in groups" :key="group.title" class="min-w-0">
            <h2 class="text-xl">{{ group.title }}</h2>
            <ul class="mt-4 space-y-4">
              <li v-for="subject in group.items" :key="subject.key">
                <div class="flex items-baseline justify-between gap-3">
                  <span class="min-w-0 truncate font-medium">{{ subject.name }}</span>
                  <span class="shrink-0 font-semibold tabular-nums">{{ formatAverage(subject.average) }}</span>
                </div>
                <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-soft" aria-hidden="true">
                  <div class="h-full rounded-full" :class="group.bar" :style="{ width: `${(subject.average / settings.scale) * 100}%` }" />
                </div>
                <p class="mt-1 text-xs text-muted">
                  {{ plural(subject.count, 'note') }}<template v-if="subject.trend !== null">, évolution {{ formatDelta(subject.trend) }}</template>
                </p>
              </li>
            </ul>
          </section>
        </div>
      </template>

      <section class="card min-w-0 p-5 sm:p-6">
        <h2 class="text-xl">Comparer deux analyses</h2>
        <p v-if="store.real.length < 2" class="mt-2 text-muted">Enregistre une deuxième analyse pour comparer tes résultats matière par matière.</p>
        <template v-else>
          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <div class="min-w-0">
              <label for="compare-before" class="mb-1 block text-sm font-medium">De</label>
              <select id="compare-before" v-model="beforeId" class="field truncate">
                <option v-for="a in store.real" :key="a.id" :value="a.id">{{ optionLabel(a) }}</option>
              </select>
            </div>
            <div class="min-w-0">
              <label for="compare-after" class="mb-1 block text-sm font-medium">À</label>
              <select id="compare-after" v-model="afterId" class="field truncate">
                <option v-for="a in store.real" :key="a.id" :value="a.id">{{ optionLabel(a) }}</option>
              </select>
            </div>
          </div>
          <p v-if="!comparison" class="mt-5 text-muted" role="status">Choisis deux analyses différentes.</p>
          <table v-else class="mt-5 w-full table-fixed text-sm">
            <caption class="sr-only">Moyennes sur {{ settings.scale }} et écarts par matière</caption>
            <thead>
              <tr class="border-b border-line text-muted">
                <th scope="col" class="w-2/5 py-2 text-left font-medium">Matière</th>
                <th scope="col" class="py-2 text-right font-medium">Avant</th>
                <th scope="col" class="py-2 text-right font-medium">Après</th>
                <th scope="col" class="py-2 text-right font-medium">Écart</th>
              </tr>
            </thead>
            <tbody class="tabular-nums">
              <tr class="border-b border-line font-semibold">
                <th scope="row" class="py-3 text-left">Moyenne</th>
                <td class="text-right">{{ formatAverage(comparison.before) }}</td>
                <td class="text-right">{{ formatAverage(comparison.after) }}</td>
                <td class="text-right" :class="deltaClass(comparison.delta)">{{ deltaText(comparison.delta) }}</td>
              </tr>
              <tr v-for="line in comparison.lines" :key="line.key" class="border-b border-line last:border-0">
                <th scope="row" class="truncate py-3 pr-2 text-left font-normal" :title="line.name">{{ line.name }}</th>
                <td class="text-right">{{ formatAverage(line.before) }}</td>
                <td class="text-right">{{ formatAverage(line.after) }}</td>
                <td class="text-right font-semibold" :class="deltaClass(line.delta)">{{ deltaText(line.delta) }}</td>
              </tr>
            </tbody>
          </table>
        </template>
      </section>
    </template>
  </div>
</template>
