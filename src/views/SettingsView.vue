<script setup lang="ts">
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import { Download, Trash2, Upload } from '@lucide/vue'
import { plural, toDayKey } from '@/domain/format'
import { useAnalysesStore } from '@/stores/analyses'
import { useScanStore } from '@/stores/scan'
import { useSettingsStore, type Settings } from '@/stores/settings'

const settings = useSettingsStore()
const store = useAnalysesStore()
const scan = useScanStore()
const { firstName, className, school, theme, ocrLanguage, scale } = storeToRefs(settings)

const THEMES: { value: Settings['theme']; label: string }[] = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
  { value: 'system', label: 'Système' },
]
const LANGUAGES: { value: Settings['ocrLanguage']; label: string }[] = [
  { value: 'fra', label: 'Français' },
  { value: 'eng', label: 'Anglais' },
  { value: 'both', label: 'Les deux' },
]
const SCALES: Settings['scale'][] = [10, 20, 100]
const choice =
  'relative flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface px-2 text-center text-sm font-semibold transition-colors hover:bg-soft has-checked:border-accent has-checked:bg-mint has-checked:text-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent'

const fileInput = ref<HTMLInputElement | null>(null)
const dialog = ref<HTMLDialogElement | null>(null)
const message = ref('')
const error = ref('')
const clearError = ref('')

function exportData() {
  error.value = ''
  const url = URL.createObjectURL(new Blob([store.exportJson()], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `notesnap-${toDayKey(new Date())}.json`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  message.value = 'Sauvegarde créée.'
}

async function importData(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  message.value = ''
  error.value = ''
  try {
    const count = store.importJson(await file.text())
    if (count > 0) message.value = `${plural(count, 'analyse importée', 'analyses importées')}.`
    else error.value = 'Cette sauvegarde ne contient aucune analyse lisible.'
  } catch (cause) {
    error.value =
      cause instanceof SyntaxError || !(cause instanceof Error)
        ? 'Ce fichier est illisible. Choisis un fichier .json exporté depuis NoteSnap.'
        : `${cause.message}.`
  } finally {
    input.value = ''
  }
}

function openClear() {
  clearError.value = ''
  dialog.value?.showModal()
}
function clearAll() {
  if (!store.clear()) {
    clearError.value = 'Le navigateur a refusé l’effacement. Réessaie.'
    return
  }
  scan.reset()
  settings.reset()
  error.value = ''
  message.value = 'Toutes tes données ont été effacées.'
  dialog.value?.close()
}
</script>

<template>
  <div class="max-w-2xl space-y-10">
    <header>
      <h1 class="text-3xl">Paramètres</h1>
      <p class="mt-1 text-muted">Tes réglages sont enregistrés automatiquement sur cet appareil.</p>
    </header>

    <section>
      <h2 class="text-xl">Profil</h2>
      <p class="mt-1 text-sm text-muted">Facultatif. Ces informations figurent sur tes exports PDF.</p>
      <div class="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label for="first-name" class="mb-1 block text-sm font-medium">Prénom</label>
          <input id="first-name" v-model="firstName" type="text" class="field" maxlength="60" autocomplete="given-name" />
        </div>
        <div>
          <label for="class-name" class="mb-1 block text-sm font-medium">Classe</label>
          <input id="class-name" v-model="className" type="text" class="field" maxlength="60" autocomplete="off" />
        </div>
        <div class="sm:col-span-2">
          <label for="school" class="mb-1 block text-sm font-medium">Établissement</label>
          <input id="school" v-model="school" type="text" class="field" maxlength="120" autocomplete="organization" />
        </div>
      </div>
    </section>

    <section class="space-y-6 border-t border-line pt-8">
      <h2 class="text-xl">Préférences</h2>
      <fieldset>
        <legend class="mb-2 text-sm font-medium">Thème</legend>
        <div class="grid grid-cols-3 gap-2">
          <label v-for="option in THEMES" :key="option.value" :class="choice">
            <input v-model="theme" type="radio" name="theme" :value="option.value" class="sr-only" />{{ option.label }}
          </label>
        </div>
      </fieldset>
      <fieldset aria-describedby="language-help">
        <legend class="mb-2 text-sm font-medium">Langue des bulletins</legend>
        <div class="grid grid-cols-3 gap-2">
          <label v-for="option in LANGUAGES" :key="option.value" :class="choice">
            <input v-model="ocrLanguage" type="radio" name="language" :value="option.value" class="sr-only" />{{ option.label }}
          </label>
        </div>
        <p id="language-help" class="mt-2 text-sm text-muted">Chaque langue est un téléchargement. Choisis « Les deux » seulement si tes bulletins sont bilingues.</p>
      </fieldset>
      <fieldset aria-describedby="scale-help">
        <legend class="mb-2 text-sm font-medium">Échelle des moyennes</legend>
        <div class="grid grid-cols-3 gap-2">
          <label v-for="option in SCALES" :key="option" :class="choice">
            <input v-model="scale" type="radio" name="scale" :value="option" class="sr-only" />Sur {{ option }}
          </label>
        </div>
        <p id="scale-help" class="mt-2 text-sm text-muted">Change l’affichage de toutes tes moyennes. Tes notes d’origine ne sont pas modifiées.</p>
      </fieldset>
    </section>

    <section class="border-t border-line pt-8">
      <h2 class="text-xl">Données</h2>
      <p class="mt-1 text-sm text-muted">
        {{ store.items.length ? plural(store.items.length, 'analyse enregistrée', 'analyses enregistrées') : 'Aucune analyse enregistrée' }} sur cet appareil. Exporte une sauvegarde avant de changer de téléphone.
      </p>
      <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button type="button" class="btn-outline" :disabled="!store.items.length" @click="exportData">
          <Download class="size-5" aria-hidden="true" /> Exporter (JSON)
        </button>
        <button type="button" class="btn-outline" @click="fileInput?.click()">
          <Upload class="size-5" aria-hidden="true" /> Importer (JSON)
        </button>
        <input ref="fileInput" type="file" accept="application/json,.json" class="hidden" aria-label="Fichier de sauvegarde" @change="importData" />
        <button type="button" class="btn-danger" @click="openClear">
          <Trash2 class="size-5" aria-hidden="true" /> Tout effacer
        </button>
      </div>
      <p class="mt-3 text-sm font-medium text-accent" role="status">{{ message }}</p>
      <p v-if="error" class="text-sm font-medium text-pen" role="alert">{{ error }}</p>
    </section>

    <section class="border-t border-line pt-8">
      <h2 class="text-xl">À propos</h2>
      <p class="mt-1 text-muted">NoteSnap, version 1.0.0</p>
      <RouterLink :to="{ name: 'help' }" class="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">Aide et confidentialité</RouterLink>
    </section>

    <dialog
      ref="dialog"
      aria-labelledby="clear-title"
      class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-black/50"
    >
      <h2 id="clear-title" class="text-xl">Tout effacer ?</h2>
      <p class="mt-2 text-muted">Tes analyses, ton profil et tes préférences seront supprimés de cet appareil. Cette action est définitive.</p>
      <p v-if="clearError" role="alert" class="mt-3 text-sm text-pen">{{ clearError }}</p>
      <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" class="btn-outline" autofocus @click="dialog?.close()">Annuler</button>
        <button type="button" class="btn-danger" @click="clearAll">Tout effacer</button>
      </div>
    </dialog>
  </div>
</template>
