<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, Camera, PencilLine } from '@lucide/vue'
import AnalysisRow from '@/components/AnalysisRow.vue'
import RedCircle from '@/components/RedCircle.vue'
import { analysisName, formatAverage, formatDay, formatDelta, plural } from '@/domain/format'
import { evolution, mean, subjectStats } from '@/domain/stats'
import { useAnalysesStore } from '@/stores/analyses'
import { useScanStore } from '@/stores/scan'
import { useSettingsStore } from '@/stores/settings'

const store = useAnalysesStore()
const settings = useSettingsStore()
const scan = useScanStore()
const router = useRouter()

const points = computed(() => evolution(store.real, settings.scale))
const average = computed(() => mean(points.value.map((p) => p.average)))
const latest = computed(() => points.value.at(-1) ?? null)
const delta = computed(() => {
  const previous = points.value.at(-2)
  return latest.value && previous ? latest.value.average - previous.average : null
})
const subjectCount = computed(() => subjectStats(store.real, settings.scale).length)
const firstName = computed(() => settings.firstName.trim())

function startManual() {
  scan.startManual()
  void router.push({ name: 'verify' })
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="min-w-0 text-3xl break-words">{{ firstName ? `Bonjour ${firstName}` : 'Tableau de bord' }}</h1>
      <RouterLink v-if="latest" :to="{ name: 'import' }" class="btn-gold">
        <Camera class="size-5" aria-hidden="true" /> Nouvelle analyse
      </RouterLink>
    </header>

    <section v-if="!latest" class="rounded-3xl bg-forest px-6 py-10 text-white sm:px-10 sm:py-14">
      <h2 class="max-w-md text-3xl sm:text-4xl">Ta première moyenne commence par une photo</h2>
      <p class="mt-4 max-w-lg text-white/80">
        Prends ton bulletin en photo. NoteSnap lit les notes et les coefficients, tu vérifies, puis ta moyenne s’affiche avec le détail du calcul.
      </p>
      <div class="mt-8 flex flex-col gap-3 sm:flex-row">
        <RouterLink :to="{ name: 'import' }" class="btn-gold">
          <Camera class="size-5" aria-hidden="true" /> Scanner un bulletin
        </RouterLink>
        <button type="button" class="btn border border-white/30 text-white hover:bg-white/10" @click="startManual">
          <PencilLine class="size-5" aria-hidden="true" /> Saisir à la main
        </button>
      </div>
      <p v-if="store.recent.length" class="mt-6 text-sm text-white/80">
        Les exemples ne comptent pas ici. Tu les retrouves dans
        <RouterLink :to="{ name: 'history' }" class="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4">l’historique</RouterLink>.
      </p>
    </section>

    <template v-else>
      <div class="grid gap-4 lg:grid-cols-5">
        <section class="flex flex-col justify-between gap-8 rounded-3xl bg-forest p-6 text-white sm:p-8 lg:col-span-3">
          <h2 class="text-lg text-white/85">
            {{ points.length > 1 ? `Moyenne de tes ${points.length} analyses` : 'Moyenne de ta seule analyse' }}
          </h2>
          <p class="flex flex-wrap items-baseline gap-x-3 font-display" style="--c-pen: #ff7a6e">
            <RedCircle><span class="text-6xl font-semibold tabular-nums sm:text-7xl">{{ formatAverage(average) }}</span></RedCircle>
            <span class="text-2xl text-white/75">/ {{ settings.scale }}</span>
          </p>
          <p class="text-sm text-white/80">{{ plural(subjectCount, 'matière suivie', 'matières suivies') }}</p>
        </section>

        <section class="card flex min-w-0 flex-col p-6 lg:col-span-2">
          <h2 class="text-lg">Dernière analyse</h2>
          <p class="mt-1 truncate text-sm text-muted">{{ analysisName(latest.analysis) }}, {{ formatDay(latest.analysis.date) }}</p>
          <p class="mt-5 font-display text-4xl font-semibold tabular-nums">
            {{ formatAverage(latest.average) }}<span class="text-lg text-muted"> / {{ settings.scale }}</span>
          </p>
          <p v-if="delta !== null" class="mt-2 text-sm text-muted">
            <template v-if="formatDelta(delta) === '='">Identique à la précédente</template>
            <template v-else>
              <strong class="font-semibold tabular-nums" :class="delta > 0 ? 'text-accent' : 'text-pen'">{{ formatDelta(delta) }}</strong>
              par rapport à la précédente
            </template>
          </p>
          <p v-else class="mt-2 text-sm text-muted">Ajoute un autre bulletin pour voir ta progression.</p>
          <RouterLink :to="{ name: 'analysis', params: { id: latest.analysis.id } }" class="mt-auto inline-flex min-h-11 items-center gap-2 self-start pt-4 font-semibold text-accent hover:underline">
            Voir le détail <ArrowRight class="size-4" aria-hidden="true" />
          </RouterLink>
        </section>
      </div>

      <section>
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-xl">Analyses récentes</h2>
          <RouterLink :to="{ name: 'history' }" class="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">Tout voir</RouterLink>
        </div>
        <ul class="mt-2 divide-y divide-line">
          <li v-for="analysis in store.real.slice(0, 4)" :key="analysis.id" class="flex py-1">
            <AnalysisRow :analysis="analysis" />
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
