<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from '@lucide/vue'
import { analysisName, formatAverage, formatDay, plural } from '@/domain/format'
import { computeResult } from '@/domain/grades'
import type { Analysis } from '@/domain/types'
import { useSettingsStore } from '@/stores/settings'

const props = defineProps<{ analysis: Analysis }>()
const settings = useSettingsStore()
const result = computed(() => computeResult(props.analysis.subjects, settings.scale))
</script>

<template>
  <RouterLink
    :to="{ name: 'analysis', params: { id: analysis.id } }"
    class="group flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-xl p-2 transition-colors hover:bg-soft"
  >
    <span class="flex size-14 shrink-0 items-center justify-center rounded-full bg-mint font-display text-base font-semibold text-accent tabular-nums">
      <span class="sr-only">Moyenne : </span>{{ formatAverage(result.general) }}<span class="sr-only"> sur {{ settings.scale }}</span>
    </span>
    <span class="min-w-0 flex-1">
      <span class="flex min-w-0 items-center gap-2">
        <span class="truncate font-semibold">{{ analysisName(analysis) }}</span>
        <span v-if="analysis.source === 'example'" class="shrink-0 rounded-md bg-warnbg px-1.5 py-0.5 text-xs font-medium text-warn">Exemple</span>
      </span>
      <span class="block truncate text-sm text-muted">
        {{ formatDay(analysis.date) }}, {{ plural(analysis.subjects.length, 'matière') }}
      </span>
    </span>
    <ChevronRight class="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
  </RouterLink>
</template>
