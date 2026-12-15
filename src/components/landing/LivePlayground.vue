<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus, RotateCcw, X } from '@lucide/vue'
import RedCircle from '@/components/RedCircle.vue'
import { formatAverage, formatNumber } from '@/domain/format'
import { appreciate, computeResult, parseNumber, validateRow } from '@/domain/grades'
import type { DraftRow, Subject } from '@/domain/types'

const MAX_ROWS = 8
let nextId = 0
const makeRow = (name = '', grade = '', coefficient = ''): DraftRow => ({
  id: `essai-${nextId++}`,
  name,
  grade,
  scale: '20',
  coefficient,
})
const example = () => [
  makeRow('Mathématiques', '16,5', '4'),
  makeRow('Physique', '15', '3'),
  makeRow('SVT', '17', '2'),
  makeRow('Français', '14,5', '4'),
  makeRow('Anglais', '17', '2'),
]

const rows = ref<DraftRow[]>(example())
const checks = computed(() => rows.value.map((row) => validateRow(row)))
const result = computed(() =>
  computeResult(checks.value.map((check) => check.subject).filter((s): s is Subject => s !== null)),
)
const bars = computed(() => result.value.lines.filter((line) => line.normalized !== null))
const remark = computed(() => (result.value.general === null ? null : appreciate(result.value.general)))
const lever = computed(() => {
  const top = [...bars.value].sort((a, b) => b.coefficient - a.coefficient)[0]
  return top ? { name: top.subject.name, gain: formatAverage(top.share) } : null
})

const firstError = (index: number) => Object.values(checks.value[index]?.errors ?? {})[0]
const label = (row: DraftRow, index: number) => row.name.trim() || `matière ${index + 1}`
const product = (row: DraftRow) => {
  const grade = parseNumber(row.grade)
  const coefficient = parseNumber(row.coefficient)
  return grade.kind === 'value' && coefficient.kind === 'value'
    ? `${formatNumber(grade.value)} × ${formatNumber(coefficient.value)} = ${formatNumber(grade.value * coefficient.value)}`
    : ''
}
const percent = (value: number | null) => `${((value ?? 0) / 20) * 100}%`
</script>

<template>
  <div class="card grid overflow-hidden lg:grid-cols-[1.05fr_1fr]">
    <div class="min-w-0 p-4 sm:p-7">
      <div class="mb-4 flex items-center justify-between gap-3">
        <h3 class="text-xl">Bulletin <span class="ml-1 rounded-md bg-warnbg px-2 py-1 font-sans text-xs font-semibold text-warn">Exemple</span></h3>
        <button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-accent hover:bg-soft" @click="rows = example()">
          <RotateCcw class="size-4" aria-hidden="true" /> Réinitialiser
        </button>
      </div>
      <div class="cols mb-1 text-xs font-semibold text-muted" aria-hidden="true">
        <span>Matière</span><span class="text-center">Note /20</span><span class="text-center">Coef.</span><span />
      </div>
      <ul class="space-y-2">
        <li v-for="(row, index) in rows" :key="row.id">
          <div class="cols">
            <input v-model="row.name" class="field min-w-0" type="text" maxlength="40" placeholder="Matière" :aria-label="`Nom de la matière ${index + 1}`" :aria-invalid="!!checks[index]?.errors.name" />
            <input v-model="row.grade" class="field min-w-0 px-1! text-center font-semibold tabular-nums" type="text" inputmode="decimal" :aria-label="`Note sur 20, ${label(row, index)}`" :aria-invalid="!!checks[index]?.errors.grade" />
            <input v-model="row.coefficient" class="field min-w-0 px-1! text-center tabular-nums" type="text" inputmode="decimal" :aria-label="`Coefficient, ${label(row, index)}`" :aria-invalid="!!checks[index]?.errors.coefficient" />
            <button type="button" class="grid size-11 place-items-center rounded-lg text-muted hover:bg-soft hover:text-ink" :aria-label="`Retirer ${label(row, index)}`" @click="rows.splice(index, 1)">
              <X class="size-4" aria-hidden="true" />
            </button>
          </div>
          <p v-if="firstError(index)" class="mt-1 text-sm text-pen" role="alert">{{ firstError(index) }}</p>
          <p v-else class="mt-0.5 pl-3 text-xs text-muted tabular-nums">{{ product(row) }}</p>
        </li>
      </ul>
      <button v-if="rows.length < MAX_ROWS" type="button" class="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-accent hover:bg-soft" @click="rows.push(makeRow())">
        <Plus class="size-4" aria-hidden="true" /> Ajouter une matière
      </button>
    </div>

    <div class="flex min-w-0 flex-col bg-forest p-4 text-white sm:p-7" style="--c-pen: #ff7a6e">
      <div class="flex items-end justify-between gap-4" role="status">
        <div>
          <p class="text-sm text-white/80">Ta moyenne</p>
          <p class="font-display text-5xl font-semibold tabular-nums sm:text-6xl"><RedCircle>{{ formatAverage(result.general) }}</RedCircle></p>
        </div>
        <p v-if="remark" class="pb-3 text-right font-semibold text-gold">{{ remark.label }}</p>
      </div>

      <div class="relative mt-10 flex h-56 flex-1 items-end gap-1 border-b border-white/30" aria-hidden="true">
        <div v-for="line in bars" :key="line.subject.id" class="bar" :style="{ flexGrow: line.coefficient, height: percent(line.normalized) }" :class="(line.normalized ?? 0) >= (result.general ?? 0) ? 'bg-gold text-[#1d2922]' : 'bg-[#a9d9bf] text-[#10261a]'">
          <span class="block truncate pt-1.5 text-center text-sm font-bold tabular-nums">{{ formatNumber(line.normalized) }}</span>
        </div>
        <div v-if="result.general !== null" class="mean-line" :style="{ bottom: percent(result.general) }" />
        <p v-if="!bars.length" class="m-auto text-center text-white/80">Entre une note pour voir les colonnes.</p>
      </div>
      <div class="mt-2 flex gap-1 text-xs text-white/90" aria-hidden="true">
        <span v-for="line in bars" :key="line.subject.id" class="w-0 overflow-hidden text-center whitespace-nowrap" :style="{ flexGrow: line.coefficient }">{{ line.subject.name.slice(0, 4) }}</span>
      </div>
      <p class="mt-5 text-sm leading-relaxed text-white/85">
        Largeur = coefficient, hauteur = note, pointillés = moyenne.
        <template v-if="lever"> Un point de plus en {{ lever.name }} ajoute <strong class="text-gold">{{ lever.gain }}</strong> à ta moyenne.</template>
      </p>
    </div>
  </div>
</template>

<style scoped>
.cols { display: grid; grid-template-columns: minmax(0, 1fr) 4.25rem 3.5rem 2.75rem; gap: 0.375rem; align-items: center; }
.bar { width: 0; min-width: 0; border-radius: 0.5rem 0.5rem 0 0; transition: height 0.5s var(--ease-out, ease-out), flex-grow 0.5s var(--ease-out, ease-out), background-color 0.3s; }
.mean-line { position: absolute; inset-inline: 0; border-top: 2px dashed #ff7a6e; transition: bottom 0.5s var(--ease-out, ease-out); }
</style>
