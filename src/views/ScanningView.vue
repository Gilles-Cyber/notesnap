<script setup lang="ts">
import { Camera, TriangleAlert } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { OcrProgress, OcrStage } from '@/ocr/types'
import { OcrError } from '@/ocr/types'
import { useScanStore } from '@/stores/scan'
import { useSettingsStore } from '@/stores/settings'

const scan = useScanStore()
const settings = useSettingsStore()
const router = useRouter()
const controller = new AbortController()
const progress = ref<OcrProgress>({ stage: 'prepare', ratio: 0 })
const error = ref<{ message: string; code: string } | null>(null)

const STAGES: { id: OcrStage; label: string; weight: number }[] = [
  { id: 'prepare', label: 'Préparation de l’image', weight: 0.1 },
  { id: 'download', label: 'Téléchargement du moteur de lecture', weight: 0.3 },
  { id: 'init', label: 'Démarrage du moteur', weight: 0.05 },
  { id: 'recognize', label: 'Lecture du tableau', weight: 0.5 },
  { id: 'parse', label: 'Repérage des matières et des notes', weight: 0.05 },
]
const index = computed(() => STAGES.findIndex((s) => s.id === progress.value.stage))
const percent = computed(() => {
  const done = STAGES.slice(0, index.value).reduce((sum, s) => sum + s.weight, 0)
  const current = (STAGES[index.value]?.weight ?? 0) * Math.min(1, progress.value.ratio)
  return Math.round((done + current) * 100)
})
const C = 2 * Math.PI * 54

async function run() {
  error.value = null
  progress.value = { stage: 'prepare', ratio: 0 }
  try {
    // Chargé à la demande : la landing et l'app restent légères.
    const { scanImage } = await import('@/ocr/pipeline')
    const { report, photo } = await scanImage(scan.file!, {
      rotation: scan.rotation,
      languages: settings.languages,
      defaultScale: settings.scale,
      onProgress: (p) => (progress.value = p),
      signal: controller.signal,
    })
    scan.loadReport(report, photo)
    router.replace({ name: 'verify' })
  } catch (e) {
    if (controller.signal.aborted) return
    const code = e instanceof OcrError ? e.code : 'engine'
    const message = e instanceof Error ? e.message : 'La lecture a échoué.'
    error.value = { code, message }
  }
}
onMounted(() => (scan.file ? run() : router.replace({ name: 'import' })))
onBeforeUnmount(() => controller.abort())
function manual() {
  scan.startManual()
  router.push({ name: 'verify' })
}
</script>

<template>
  <div class="mx-auto max-w-xl py-6 text-center">
    <template v-if="!error">
      <div class="relative mx-auto size-48" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100" aria-label="Avancement de la lecture">
        <svg viewBox="0 0 120 120" class="size-full -rotate-90">
          <circle cx="60" cy="60" r="54" fill="none" stroke="var(--c-mint)" stroke-width="9" />
          <circle cx="60" cy="60" r="54" fill="none" stroke="var(--c-accent)" stroke-width="9" stroke-linecap="round" :stroke-dasharray="C" :stroke-dashoffset="C * (1 - percent / 100)" style="transition: stroke-dashoffset 0.3s ease-out" />
        </svg>
        <div class="absolute inset-0 grid place-items-center">
          <Camera class="size-10 text-accent" aria-hidden="true" />
          <span class="absolute bottom-9 text-sm font-semibold tabular-nums text-muted">{{ percent }} %</span>
        </div>
      </div>
      <h1 class="mt-6 text-3xl">Lecture de ton bulletin</h1>
      <p class="mt-1 text-muted" aria-live="polite">{{ STAGES[index]?.label }}…</p>
      <ol class="mx-auto mt-8 max-w-sm space-y-2 text-left text-sm">
        <li v-for="(s, i) in STAGES" :key="s.id" class="flex items-center gap-3" :class="i <= index ? 'text-ink' : 'text-muted'">
          <span class="grid size-6 place-items-center rounded-full text-xs font-semibold" :class="i < index ? 'bg-accent text-surface' : i === index ? 'bg-mint text-strong' : 'bg-soft'">{{ i + 1 }}</span>{{ s.label }}
        </li>
      </ol>
      <p class="mt-8 rounded-xl bg-soft px-4 py-3 text-sm text-muted">Au premier lancement, ton navigateur télécharge le moteur de lecture et la langue du bulletin (environ 2,2 Mo en tout, dont 0,7 Mo pour le français). Sur une connexion lente, ça peut durer un moment. Ce téléchargement n’a lieu qu’une fois ; si la connexion coupe, « Réessayer » reprend la lecture.</p>
      <button class="btn-outline mt-6" type="button" @click="router.replace({ name: 'import' })">Annuler</button>
    </template>

    <template v-else>
      <span class="mx-auto grid size-16 place-items-center rounded-2xl bg-warnbg text-warn"><TriangleAlert class="size-8" aria-hidden="true" /></span>
      <h1 class="mt-5 text-3xl">La lecture n’a pas abouti</h1>
      <p class="mt-3 text-muted" role="alert">{{ error.message }}</p>
      <div class="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <button v-if="error.code === 'network' || error.code === 'engine'" class="btn-strong" type="button" @click="run">Réessayer</button>
        <button class="btn-outline" type="button" @click="router.replace({ name: 'import' })">Changer d’image</button>
        <button class="btn-gold" type="button" @click="manual">Saisir à la main</button>
      </div>
    </template>
  </div>
</template>
