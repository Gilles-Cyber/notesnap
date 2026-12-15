<script setup lang="ts">
import { Check, Copy, Download, MessageCircle, PenLine, RefreshCw, Save, ScanLine, Share2 } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { analysisName, formatAverage, formatDay, formatDelta, formatNumber, periodLabel, plural } from '@/domain/format'
import { appreciate, computeResult, roundGrade } from '@/domain/grades'
import { exportPdf } from '@/services/pdf'
import { useAnalysesStore } from '@/stores/analyses'
import { useScanStore } from '@/stores/scan'
import { useSettingsStore } from '@/stores/settings'
import RedCircle from '@/components/RedCircle.vue'

const props = defineProps<{ id?: string }>()
const router = useRouter()
const scan = useScanStore()
const store = useAnalysesStore()
const settings = useSettingsStore()

/** Analyse enregistrée (route /historique/:id) ou calcul en cours. */
const saved = computed(() => (props.id ? store.get(props.id) : undefined))
const analysis = computed(() => saved.value ?? scan.result)
const isDraft = computed(() => !props.id)
const alreadySaved = computed(() => !!analysis.value && !!store.get(analysis.value.id))
const scale = computed(() => settings.scale)
const result = computed(() => (analysis.value ? computeResult(analysis.value.subjects, scale.value) : null))
const appreciation = computed(() => (result.value?.general != null ? appreciate(result.value.general, scale.value) : null))

onMounted(() => {
  if (!analysis.value) router.replace(props.id ? { name: 'history' } : { name: 'import' })
})

const printedDelta = computed(() => {
  const p = analysis.value?.printedAverage
  const g = result.value?.general
  if (!p || g == null) return null
  const onScale = (p.value / p.scale) * scale.value
  return { printed: onScale, delta: g - onScale }
})
const sorted = computed(() =>
  [...(result.value?.lines ?? [])].filter((l) => l.normalized !== null).sort((a, b) => b.normalized! - a.normalized!),
)
const ignored = computed(() => (result.value?.lines ?? []).filter((l) => l.normalized === null))

const saveError = ref('')
/** Enregistre, puis passe au bulletin suivant (caméra) ou affiche l'analyse enregistrée. */
function save(next = false) {
  if (!analysis.value) return
  if (!store.save(analysis.value)) {
    saveError.value = 'Ton navigateur refuse l’enregistrement (stockage plein ou navigation privée). Exporte en PDF pour garder le résultat.'
    return
  }
  const id = analysis.value.id
  scan.reset()
  if (next) router.replace({ name: 'import', query: { camera: '1' } })
  else router.replace({ name: 'analysis', params: { id } })
}
function editAgain() {
  if (!analysis.value) return
  scan.edit(analysis.value)
  router.push({ name: 'verify' })
}
const pdfBusy = ref(false)
const pdfError = ref('')
async function pdf() {
  if (!analysis.value) return
  pdfBusy.value = true
  pdfError.value = ''
  try {
    await exportPdf(analysis.value, { firstName: settings.firstName, className: settings.className, school: settings.school }, scale.value)
  } catch {
    pdfError.value = 'L’export PDF a échoué. Réessaie.'
  } finally {
    pdfBusy.value = false
  }
}

const dialog = ref<HTMLDialogElement>()
const copied = ref(false)
const shareText = computed(() => {
  if (!analysis.value || !result.value) return ''
  const lines = sorted.value.map((l) => `• ${l.subject.name} : ${formatNumber(l.subject.grade)}/${formatNumber(l.subject.scale)}`)
  return [
    `Ma moyenne : ${formatAverage(result.value.general)}/${scale.value} (${analysisName(analysis.value)})`,
    ...lines,
    'Calculée avec NoteSnap',
  ].join('\n')
})
const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
async function nativeShare() {
  try {
    await navigator.share({ title: 'Ma moyenne NoteSnap', text: shareText.value })
  } catch {
    /* partage annulé par l'élève */
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(shareText.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2500)
  } catch {
    copied.value = false
  }
}
const whatsapp = computed(() => `https://wa.me/?text=${encodeURIComponent(shareText.value)}`)
const maxBar = computed(() => Math.max(scale.value, 1))
const levelClass = { excellent: 'bg-mint text-strong', good: 'bg-mint text-strong', fair: 'bg-warnbg text-warn', low: 'bg-warnbg text-warn' } as const
</script>

<template>
  <div v-if="analysis && result">
    <RouterLink v-if="!isDraft" to="/app/historique" class="text-sm font-medium text-muted hover:text-ink">← Historique</RouterLink>
    <h1 class="mt-1 text-3xl sm:text-4xl">{{ isDraft ? 'Ta moyenne est prête' : analysisName(analysis) }}</h1>
    <p class="mt-1 text-sm text-muted">
      {{ [periodLabel(analysis.period), formatDay(analysis.date), plural(result.gradedCount, 'matière notée', 'matières notées')].filter(Boolean).join(' · ') }}
    </p>
    <p v-if="analysis.source === 'example'" class="mt-3 inline-block rounded-lg bg-warnbg px-3 py-2 text-sm text-warn">Exemple fictif : exclu de tes statistiques.</p>

    <div class="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section class="rounded-3xl bg-forest p-6 text-white sm:p-8" aria-labelledby="moy">
        <h2 id="moy" class="text-sm font-medium text-white/80">{{ result.mode === 'weighted' ? 'Moyenne générale pondérée' : 'Moyenne simple (aucun coefficient)' }}</h2>
        <p class="mt-3 flex flex-wrap items-baseline gap-x-3 font-display">
          <RedCircle><span data-testid="general-average" class="text-7xl font-semibold tabular-nums sm:text-8xl">{{ formatAverage(result.general) }}</span></RedCircle>
          <span class="text-3xl text-white/80">/ {{ scale }}</span>
        </p>
        <p v-if="appreciation" class="mt-5 inline-flex rounded-full px-3 py-1 text-sm font-semibold" :class="levelClass[appreciation.level]">{{ appreciation.label }}<span class="sr-only"> (appréciation indicative)</span></p>
        <p v-if="appreciation" class="mt-2 max-w-md text-white/85">{{ appreciation.message }} <span class="text-white/65">Appréciation indicative, seul le bulletin fait foi.</span></p>
        <dl class="mt-6 grid grid-cols-3 gap-3 border-t border-white/15 pt-5 text-sm">
          <div><dt class="text-white/70">Matières</dt><dd class="text-xl font-semibold tabular-nums">{{ result.gradedCount }}</dd></div>
          <div><dt class="text-white/70">Coefficients</dt><dd class="text-xl font-semibold tabular-nums">{{ formatNumber(result.totalCoefficients) }}</dd></div>
          <div><dt class="text-white/70">Moyenne simple</dt><dd class="text-xl font-semibold tabular-nums">{{ formatAverage(result.simple) }}</dd></div>
        </dl>
      </section>

      <aside class="card h-fit space-y-3 p-5">
        <h2 class="text-lg">Enregistrer et partager</h2>
        <button v-if="isDraft && !alreadySaved" class="btn-gold w-full" type="button" @click="save()"><Save class="size-5" aria-hidden="true" />Enregistrer</button>
        <p v-if="isDraft && alreadySaved" class="text-sm text-accent">Cette analyse est déjà enregistrée.</p>
        <button v-if="isDraft && !alreadySaved" class="btn-strong w-full" type="button" @click="save(true)"><ScanLine class="size-5" aria-hidden="true" />Scanner le suivant</button>
        <p v-if="isDraft && !alreadySaved" class="-mt-1 text-xs text-muted">Celui-ci est gardé dans l’historique avant d’ouvrir la caméra.</p>
        <RouterLink v-if="!isDraft || alreadySaved" :to="{ name: 'import', query: { camera: '1' } }" class="btn-strong w-full" @click="scan.reset()"><ScanLine class="size-5" aria-hidden="true" />Scanner le suivant</RouterLink>
        <p v-if="saveError" role="alert" class="text-sm text-pen">{{ saveError }}</p>
        <button class="btn-outline w-full" type="button" :disabled="pdfBusy" @click="pdf"><Download class="size-5" aria-hidden="true" />{{ pdfBusy ? 'Création du PDF…' : 'Exporter en PDF' }}</button>
        <p v-if="pdfError" role="alert" class="text-sm text-pen">{{ pdfError }}</p>
        <button class="btn-outline w-full" type="button" @click="dialog?.showModal()"><Share2 class="size-5" aria-hidden="true" />Partager le résultat</button>
        <button class="btn-outline w-full" type="button" @click="editAgain"><PenLine class="size-5" aria-hidden="true" />Corriger les notes</button>
        <RouterLink to="/app/scanner" class="btn-outline w-full" @click="scan.reset()"><RefreshCw class="size-5" aria-hidden="true" />Nouvelle analyse</RouterLink>
      </aside>
    </div>

    <p v-if="printedDelta" class="mt-6 rounded-xl bg-soft px-4 py-3 text-sm">
      Moyenne imprimée sur ton document : <strong>{{ formatAverage(printedDelta.printed) }}</strong>.
      <template v-if="Math.abs(printedDelta.delta) < 0.02">Elle correspond au calcul.</template>
      <template v-else>Écart avec le calcul : {{ formatDelta(printedDelta.delta) }}. Vérifie une note ou un coefficient, ou une matière absente du tableau.</template>
    </p>

    <section class="card mt-6 p-5 sm:p-6" aria-labelledby="det">
      <h2 id="det" class="text-xl">Détail par matière</h2>
      <p class="mt-1 text-sm text-muted">Chaque note est ramenée sur {{ scale }}. Moyenne pondérée = Σ(note × coefficient) ÷ Σ coefficients = {{ formatNumber(roundGrade(result.totalPoints)) }} ÷ {{ formatNumber(result.totalCoefficients) }}.</p>
      <ul class="mt-4 divide-y divide-line">
        <li v-for="l in sorted" :key="l.subject.id" class="py-3">
          <div class="flex items-baseline justify-between gap-3">
            <span class="min-w-0 truncate font-medium">{{ l.subject.name }}</span>
            <span class="shrink-0 tabular-nums"><strong>{{ formatNumber(l.subject.grade) }}</strong><span class="text-muted"> / {{ formatNumber(l.subject.scale) }} · coef. {{ formatNumber(l.coefficient) }}</span></span>
          </div>
          <div class="mt-2 h-2 rounded-full bg-soft" role="img" :aria-label="`${l.subject.name} : ${formatAverage(l.normalized)} sur ${scale}`">
            <div class="h-full rounded-full bg-accent" :style="{ width: `${Math.min(100, (l.normalized! / maxBar) * 100)}%` }" />
          </div>
        </li>
      </ul>
      <p v-if="ignored.length" class="mt-4 text-sm text-muted">Non comptées (sans note) : {{ ignored.map((l) => l.subject.name).join(', ') }}.</p>
      <p v-if="result.assumedCoefficientCount" class="mt-2 text-sm text-warn">{{ plural(result.assumedCoefficientCount, 'matière') }} sans coefficient {{ result.assumedCoefficientCount > 1 ? 'sont comptées' : 'est comptée' }} avec 1.</p>
    </section>

    <dialog ref="dialog" aria-labelledby="share-title" class="m-auto w-[min(92vw,28rem)] rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-black/50" @click="($event.target as HTMLElement).tagName === 'DIALOG' && dialog?.close()">
      <h2 id="share-title" class="text-xl">Partager ta moyenne</h2>
      <pre class="mt-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-xl bg-soft p-3 text-sm">{{ shareText }}</pre>
      <p class="mt-2 text-xs text-muted">Le texte contient tes notes. Ta photo n’est pas partagée.</p>
      <div class="mt-4 grid gap-2">
        <button v-if="canNativeShare" class="btn-strong" type="button" @click="nativeShare"><Share2 class="size-5" aria-hidden="true" />Partager…</button>
        <a class="btn-outline" :href="whatsapp" target="_blank" rel="noopener noreferrer"><MessageCircle class="size-5" aria-hidden="true" />WhatsApp</a>
        <button class="btn-outline" type="button" @click="copy"><component :is="copied ? Check : Copy" class="size-5" aria-hidden="true" />{{ copied ? 'Copié' : 'Copier le texte' }}</button>
        <button class="btn-outline" type="button" @click="dialog?.close()">Fermer</button>
      </div>
    </dialog>
  </div>
</template>
