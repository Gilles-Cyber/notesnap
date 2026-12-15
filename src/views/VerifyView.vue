<script setup lang="ts">
import { CircleCheck, Eye, Plus, Trash2, TriangleAlert } from '@lucide/vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { periodLabel, PERIODS } from '@/domain/format'
import { splitFraction } from '@/domain/grades'
import type { DraftRow, RowAlert, RowField } from '@/domain/types'
import { cloudAvailable } from '@/ocr/providers/cloud'
import { useScanStore } from '@/stores/scan'
import { useSettingsStore } from '@/stores/settings'

const scan = useScanStore()
const settings = useSettingsStore()
const router = useRouter()
const table = ref<HTMLElement>()
const touched = ref(false)

/** Relecture par IA : proposée seulement si le serveur a une clé et si la photo vient d'un scan. */
const aiReady = ref(false)
const rereading = ref(false)
const rereadError = ref('')

onMounted(async () => {
  if (!scan.rows.length && !scan.editing) {
    router.replace({ name: 'import' })
    return
  }
  if (scan.file && scan.source === 'scan') aiReady.value = await cloudAvailable()
})

async function rereadWithAi() {
  if (!scan.file || rereading.value) return
  rereading.value = true
  rereadError.value = ''
  try {
    const { scanImage } = await import('@/ocr/pipeline')
    const { report, photo } = await scanImage(scan.file, {
      rotation: scan.rotation,
      languages: settings.languages,
      defaultScale: settings.scale,
      engine: 'cloud',
      onProgress: () => undefined,
    })
    scan.loadReport(report, photo, 'cloud')
    touched.value = false
  } catch (e) {
    rereadError.value = e instanceof Error ? e.message : 'La lecture par IA a échoué.'
  } finally {
    rereading.value = false
  }
}

const checks = computed(() =>
  scan.rows.reduce((n, r) => n + (r.ocr?.alerts.filter((a) => a.level === 'check').length ?? 0), 0),
)
const errorFor = (i: number, field: RowField) => scan.validations[i]?.errors[field]
const alertsFor = (row: DraftRow, field: RowField) => row.ocr?.alerts.filter((a) => a.field === field) ?? []
function applySuggestion(row: DraftRow, alert: RowAlert) {
  if (alert.suggestion !== undefined) row[alert.field] = alert.suggestion
  if (row.ocr) row.ocr.alerts = row.ocr.alerts.filter((a) => a !== alert)
}
/** « 15/20 » collé dans la case note remplit aussi le barème. */
function onGrade(row: DraftRow) {
  const f = splitFraction(row.grade)
  if (f) {
    row.grade = f.grade
    row.scale = f.scale
  }
}
async function add() {
  const row = scan.addRow()
  await nextTick()
  table.value?.querySelector<HTMLInputElement>(`[data-row="${row.id}"] input`)?.focus()
}
function submit() {
  touched.value = true
  if (!scan.compute()) return
  router.push({ name: 'result' })
}
const message = computed(() => {
  if (!touched.value) return ''
  if (scan.hasErrors) return 'Corrige les cases en rouge avant de calculer.'
  if (!scan.canCompute) return 'Ajoute au moins une note pour calculer une moyenne.'
  return ''
})
const cell = 'field !min-h-11 tabular-nums'
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <h1 class="text-3xl sm:text-4xl">Vérifie les notes lues</h1>
    <p class="mt-2 max-w-prose text-muted">
      <template v-if="scan.photoUrl">La lecture automatique peut se tromper. Compare avec ta photo et corrige chaque case avant de calculer.</template>
      <template v-else>Renseigne tes matières. Laisse vide la note d’une matière sans note : elle ne sera pas comptée.</template>
    </p>
    <p v-if="scan.source === 'example'" class="mt-3 inline-block rounded-lg bg-warnbg px-3 py-2 text-sm text-warn">Exemple fictif : ces données ne comptent pas dans tes statistiques.</p>

    <p v-if="checks" class="mt-4 flex items-start gap-2 rounded-xl bg-warnbg px-4 py-3 text-sm text-warn" role="status">
      <TriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      {{ checks }} {{ checks > 1 ? 'valeurs demandent' : 'valeur demande' }} ton attention, signalée{{ checks > 1 ? 's' : '' }} ci-dessous.
    </p>
    <section v-if="aiReady" class="mt-4 rounded-xl border border-line bg-surface px-4 py-3" aria-labelledby="ai-title" data-testid="ai-reread">
      <h2 id="ai-title" class="flex items-center gap-2 text-base font-semibold"><Eye class="size-5 text-accent" aria-hidden="true" />La lecture te semble mauvaise ?</h2>
      <p class="mt-1 text-sm text-muted">Une IA peut relire la photo, souvent mieux sur un document flou ou de travers. La photo est alors envoyée à un service externe : ce site ne la garde pas, mais le fournisseur la traite selon ses propres règles. Ne l’utilise qu’avec l’accord des personnes concernées. Les lignes ci-dessous seront remplacées.</p>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <button class="btn-outline" type="button" :disabled="rereading" @click="rereadWithAi">{{ rereading ? 'Lecture par IA en cours…' : 'Relire avec l’IA' }}</button>
        <span v-if="rereadError" class="text-sm text-warn" role="alert">{{ rereadError }}</span>
      </div>
    </section>
    <p v-if="scan.printedAverage" class="mt-3 text-sm text-muted">Moyenne imprimée sur le document : <strong class="text-ink">{{ scan.printedAverage.value }}/{{ scan.printedAverage.scale }}</strong>. Tu pourras la comparer au calcul.</p>

    <div class="mt-6 grid gap-6" :class="scan.photoUrl ? 'xl:grid-cols-[22rem_1fr]' : ''">
      <figure v-if="scan.photoUrl" class="card h-fit overflow-hidden p-3 xl:sticky xl:top-6">
        <img :src="scan.photoUrl" alt="Ta photo redressée, pour comparer avec le tableau" class="max-h-96 w-full rounded-lg object-contain xl:max-h-[70vh]" />
        <figcaption class="mt-2 text-xs text-muted">{{ scan.readBy === 'cloud' ? 'Ta photo, envoyée à une IA pour la relecture' : 'Ta photo, traitée dans ton navigateur' }}</figcaption>
      </figure>

      <div ref="table" class="card p-4 sm:p-5">
        <div class="mb-4 grid gap-3 sm:grid-cols-3">
          <label class="text-sm font-medium">Nom de l’élève ou de l’analyse
            <input v-model="scan.title" class="field mt-1" placeholder="Ex. Marie Ngono" maxlength="60" data-testid="analysis-title" />
            <span v-if="scan.nameRead && scan.title" class="mt-1 block text-xs font-normal text-muted">Nom lu sur le bulletin : vérifie-le.</span></label>
          <label class="text-sm font-medium">Période
            <select v-model="scan.period" class="field mt-1">
              <option :value="null">Non précisée</option>
              <option v-for="p in PERIODS" :key="p.id" :value="p.id">{{ p.label }}</option>
            </select></label>
          <label class="text-sm font-medium">Date
            <input v-model="scan.date" type="date" class="field mt-1" /></label>
        </div>

        <div role="table" aria-label="Matières, notes, barèmes et coefficients" class="space-y-3">
          <div role="row" class="hidden grid-cols-[1fr_6rem_6rem_6rem_2.75rem] gap-2 px-1 text-xs font-semibold text-muted sm:grid">
            <span role="columnheader">Matière</span><span role="columnheader">Note</span><span role="columnheader">Barème</span><span role="columnheader">Coef.</span><span class="sr-only" role="columnheader">Actions</span>
          </div>
          <div
            v-for="(row, i) in scan.rows" :key="row.id" :data-row="row.id" role="row"
            class="rounded-xl border border-line p-3 sm:grid sm:grid-cols-[1fr_6rem_6rem_6rem_2.75rem] sm:items-start sm:gap-2 sm:border-0 sm:p-1"
          >
            <div class="min-w-0" role="cell">
              <label class="text-xs font-medium text-muted sm:sr-only" :for="`n-${row.id}`">Matière</label>
              <input :id="`n-${row.id}`" v-model="row.name" :class="[cell, errorFor(i, 'name') && 'border-pen']" placeholder="Matière" :aria-invalid="!!errorFor(i, 'name')" autocomplete="off" />
            </div>
            <div class="mt-2 grid grid-cols-3 gap-2 sm:contents">
              <div role="cell">
                <label class="text-xs font-medium text-muted sm:sr-only" :for="`g-${row.id}`">Note</label>
                <input :id="`g-${row.id}`" v-model="row.grade" inputmode="decimal" :class="[cell, errorFor(i, 'grade') && 'border-pen']" placeholder="–" :aria-invalid="!!errorFor(i, 'grade')" @change="onGrade(row)" />
              </div>
              <div role="cell">
                <label class="text-xs font-medium text-muted sm:sr-only" :for="`s-${row.id}`">Barème</label>
                <input :id="`s-${row.id}`" v-model="row.scale" inputmode="decimal" :class="[cell, errorFor(i, 'scale') && 'border-pen']" :aria-invalid="!!errorFor(i, 'scale')" />
              </div>
              <div role="cell">
                <label class="text-xs font-medium text-muted sm:sr-only" :for="`c-${row.id}`">Coefficient</label>
                <input :id="`c-${row.id}`" v-model="row.coefficient" inputmode="decimal" :class="[cell, errorFor(i, 'coefficient') && 'border-pen']" placeholder="1" :aria-invalid="!!errorFor(i, 'coefficient')" />
              </div>
            </div>
            <button type="button" class="btn-outline mt-2 !min-h-11 !px-0 sm:mt-0 sm:w-11" :aria-label="`Supprimer ${row.name || 'cette ligne'}`" @click="scan.removeRow(row.id)">
              <Trash2 class="size-5" aria-hidden="true" /><span class="ml-2 sm:hidden">Supprimer</span>
            </button>

            <ul class="col-span-full mt-1 space-y-1 text-sm empty:hidden">
              <li v-for="f in (['name', 'grade', 'scale', 'coefficient'] as RowField[])" :key="f" class="contents">
                <template v-if="errorFor(i, f)"><p class="text-pen" role="alert">{{ errorFor(i, f) }}</p></template>
              </li>
              <li v-for="(a, k) in alertsFor(row, 'name').concat(alertsFor(row, 'grade'), alertsFor(row, 'scale'), alertsFor(row, 'coefficient'))" :key="k" class="flex flex-wrap items-center gap-2" :class="a.level === 'check' ? 'text-warn' : 'text-muted'">
                <component :is="a.level === 'check' ? TriangleAlert : CircleCheck" class="size-4 shrink-0" aria-hidden="true" />
                <span>{{ a.message }}</span>
                <button v-if="a.suggestion !== undefined" type="button" class="rounded-md border border-line px-2 py-1 text-xs font-semibold text-ink hover:bg-soft" @click="applySuggestion(row, a)">Utiliser {{ a.suggestion }}</button>
              </li>
              <li v-if="row.ocr?.verified" class="flex items-center gap-2 text-accent"><CircleCheck class="size-4" aria-hidden="true" />Recoupé : note × coefficient = total imprimé</li>
              <li v-if="row.ocr && row.ocr.rawText" class="truncate text-xs text-muted" :title="row.ocr.rawText">Lu : « {{ row.ocr.rawText }} »</li>
            </ul>
          </div>
        </div>

        <div class="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" class="btn-outline" @click="add"><Plus class="size-5" aria-hidden="true" />Ajouter une matière</button>
          <p class="text-sm text-muted">{{ periodLabel(scan.period) }}</p>
        </div>
      </div>
    </div>

    <p v-if="message" role="alert" class="mt-4 text-sm font-medium text-pen">{{ message }}</p>
    <div class="mt-6 flex flex-wrap gap-3">
      <button type="submit" class="btn-gold">Calculer ma moyenne</button>
      <button type="button" class="btn-outline" @click="router.push({ name: 'import' })">Changer d’image</button>
    </div>
  </form>
</template>
