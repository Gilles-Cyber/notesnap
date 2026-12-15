<script setup lang="ts">
import { computed, ref } from 'vue'
import { Camera, Trash2 } from '@lucide/vue'
import AnalysisRow from '@/components/AnalysisRow.vue'
import { analysisName, periodLabel, plural } from '@/domain/format'
import { deburr } from '@/domain/text'
import type { Analysis } from '@/domain/types'
import { useAnalysesStore } from '@/stores/analyses'

const store = useAnalysesStore()
const query = ref('')
const dialog = ref<HTMLDialogElement | null>(null)
const target = ref<Analysis | null>(null)
const error = ref('')

const searchable = computed(() => store.recent.length > 5)
const fold = (text: string) => deburr(text).toLowerCase()
const visible = computed(() => {
  const needle = fold(query.value.trim())
  if (!searchable.value || !needle) return store.recent
  return store.recent.filter((a) =>
    fold(`${analysisName(a)} ${periodLabel(a.period) ?? ''}`).includes(needle),
  )
})

function askRemove(analysis: Analysis) {
  target.value = analysis
  error.value = ''
  dialog.value?.showModal()
}
function confirmRemove() {
  if (target.value && !store.remove(target.value.id)) {
    error.value = 'Le navigateur a refusé la suppression. Réessaie.'
    return
  }
  dialog.value?.close()
}
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-3xl">Historique</h1>
      <p v-if="store.recent.length" class="mt-1 text-muted">
        {{ plural(store.recent.length, 'analyse enregistrée', 'analyses enregistrées') }} sur cet appareil
      </p>
    </header>

    <section v-if="!store.recent.length" class="card px-6 py-12 text-center">
      <h2 class="text-xl">Aucune analyse enregistrée</h2>
      <p class="mx-auto mt-2 max-w-sm text-muted">Quand tu enregistres un résultat, il apparaît ici et tu peux le rouvrir à tout moment.</p>
      <RouterLink :to="{ name: 'import' }" class="btn-gold mt-6">
        <Camera class="size-5" aria-hidden="true" /> Scanner un bulletin
      </RouterLink>
    </section>

    <template v-else>
      <div v-if="searchable">
        <label for="history-search" class="mb-1 block text-sm font-medium">Rechercher par nom ou période</label>
        <input id="history-search" v-model="query" type="search" class="field max-w-md" placeholder="Séquence 2, trimestre…" autocomplete="off" />
      </div>

      <ul v-if="visible.length" class="card divide-y divide-line px-2">
        <li v-for="analysis in visible" :key="analysis.id" class="flex items-center gap-1 py-1.5">
          <AnalysisRow :analysis="analysis" />
          <button
            type="button"
            class="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-pen"
            :aria-label="`Supprimer ${analysisName(analysis)}`"
            @click="askRemove(analysis)"
          >
            <Trash2 class="size-5" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <div v-else class="py-8 text-center" role="status">
        <p class="break-words text-muted">Aucune analyse ne correspond à « {{ query }} ».</p>
        <button type="button" class="btn-outline mt-4" @click="query = ''">Effacer la recherche</button>
      </div>
    </template>

    <dialog
      ref="dialog"
      aria-labelledby="remove-title"
      class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-black/50"
      @close="target = null"
    >
      <h2 id="remove-title" class="text-xl">Supprimer cette analyse ?</h2>
      <p class="mt-2 break-words text-muted">
        <template v-if="target">« {{ analysisName(target) }} » sera effacée de cet appareil. </template>Cette action est définitive.
      </p>
      <p v-if="error" role="alert" class="mt-3 text-sm text-pen">{{ error }}</p>
      <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" class="btn-outline" autofocus @click="dialog?.close()">Annuler</button>
        <button type="button" class="btn-danger" @click="confirmRemove">Supprimer</button>
      </div>
    </dialog>
  </div>
</template>
