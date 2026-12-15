<script setup lang="ts">
import { Camera, FileImage, FlaskConical, PenLine, RotateCw, Upload, Video } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CameraCapture from '@/components/CameraCapture.vue'
import { useScanStore } from '@/stores/scan'
import { useSettingsStore } from '@/stores/settings'

const scan = useScanStore()
const router = useRouter()
const route = useRoute()
const settings = useSettingsStore()
const filming = ref(false)
const input = ref<HTMLInputElement>()
const camera = ref<HTMLInputElement>()
const dragging = ref(false)
const error = ref('')
const previewUrl = ref<string | null>(null)
const loadingExample = ref(false)
const MAX_BYTES = 25 * 1024 * 1024

if (!scan.file) scan.reset()
// Sur une connexion lente, charger les écrans suivants pendant que l'élève choisit sa photo.
onMounted(() => {
  const warm = () => {
    void import('./ScanningView.vue')
    void import('./VerifyView.vue')
    void import('./ResultView.vue')
  }
  if ('requestIdleCallback' in window) requestIdleCallback(warm)
  else setTimeout(warm, 1500)
  // « Scanner le suivant » rouvre directement la caméra.
  if (route.query.camera === '1' && !scan.file) openCamera()
})
watch(() => scan.file, (f) => {
  // Le moteur de lecture se charge et démarre dès qu'une image est prête.
  if (f) void import('@/ocr/pipeline').then(({ warmUpEngine }) => warmUpEngine(settings.languages))
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = f ? URL.createObjectURL(f) : null
}, { immediate: true })
onBeforeUnmount(() => previewUrl.value && URL.revokeObjectURL(previewUrl.value))

function accept(file: File | undefined | null) {
  error.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) return void (error.value = 'Ce fichier n’est pas une image. Choisis une photo JPG, PNG ou WebP.')
  if (file.size > MAX_BYTES) return void (error.value = 'Cette image dépasse 25 Mo. Reprends la photo en qualité moyenne.')
  scan.setFile(file, 'scan')
}
const onPick = (e: Event) => {
  const el = e.target as HTMLInputElement
  accept(el.files?.[0])
  el.value = ''
}
const onDrop = (e: DragEvent) => {
  dragging.value = false
  accept(e.dataTransfer?.files?.[0])
}
async function useExample() {
  if (loadingExample.value) return
  error.value = ''
  loadingExample.value = true
  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), 90_000)
  try {
    const res = await fetch('/exemple-bulletin.jpg', { signal: abort.signal })
    if (!res.ok) throw new Error()
    scan.setFile(await res.blob(), 'example')
  } catch {
    error.value = 'Impossible de charger l’exemple. Vérifie ta connexion puis réessaie.'
  } finally {
    clearTimeout(timeout)
    loadingExample.value = false
  }
}
/** Ouvre le viseur et prépare le moteur de lecture pendant que l'on cadre. */
function openCamera() {
  filming.value = true
  void import('@/ocr/pipeline').then(({ warmUpEngine }) => warmUpEngine(settings.languages))
}
function onCaptured(blob: Blob) {
  filming.value = false
  scan.setFile(blob, 'scan')
  router.push({ name: 'scanning' })
}
function manual() {
  scan.startManual()
  router.push({ name: 'verify' })
}
const rotate = () => (scan.rotation = ((scan.rotation + 90) % 360) as 0 | 90 | 180 | 270)
const isExample = computed(() => scan.source === 'example')
const tips = [
  'Pose le bulletin à plat, sous une lumière franche.',
  'Avec « Filmer », garde le téléphone immobile une seconde : la prise la plus nette est conservée.',
  'Cadre le tableau entier, bords visibles, sans doigt dessus.',
  'Tiens le téléphone au-dessus, bien parallèle à la feuille.',
  'Évite le flou et les reflets du flash sur le papier glacé.',
]
</script>

<template>
  <div>
    <CameraCapture v-if="filming" @capture="onCaptured" @close="filming = false" />
    <h1 class="text-3xl sm:text-4xl">Photographie ton bulletin</h1>
    <p class="mt-2 max-w-prose text-muted">Par défaut, la photo est lue dans ton navigateur, sans être envoyée ni conservée. Elle ne part vers une IA externe que si tu le demandes après la lecture. Tu corriges ensuite chaque note avant le calcul.</p>

    <div class="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
      <section aria-label="Importer une image">
        <div
          v-if="!scan.file"
          class="flex min-h-80 flex-col items-center justify-center gap-5 rounded-3xl border-2 border-dashed p-6 text-center transition-colors"
          :class="dragging ? 'border-accent bg-mint' : 'border-line bg-surface'"
          @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop"
        >
          <span class="grid size-16 place-items-center rounded-2xl bg-mint text-accent"><Upload class="size-8" aria-hidden="true" /></span>
          <div>
            <p class="font-display text-xl font-semibold">Glisse ta photo ici</p>
            <p class="mt-1 text-sm text-muted">JPG, PNG ou WebP, 25 Mo maximum</p>
          </div>
          <div class="flex w-full max-w-sm flex-col gap-3">
            <button class="btn-gold" type="button" @click="openCamera"><Video class="size-5" aria-hidden="true" />Filmer le bulletin</button>
            <button class="btn-strong" type="button" @click="input?.click()"><FileImage class="size-5" aria-hidden="true" />Choisir une image</button>
            <button class="btn-outline" type="button" @click="camera?.click()"><Camera class="size-5" aria-hidden="true" />Prendre une photo</button>
          </div>
          <input ref="input" type="file" accept="image/*" class="sr-only" tabindex="-1" aria-label="Choisir une image" @change="onPick" />
          <input ref="camera" type="file" accept="image/*" capture="environment" class="sr-only" tabindex="-1" aria-label="Prendre une photo" @change="onPick" />
        </div>

        <div v-else class="card overflow-hidden p-4">
          <div class="grid max-h-[28rem] place-items-center overflow-hidden rounded-xl bg-soft">
            <img :src="previewUrl ?? ''" alt="Aperçu de ta photo" class="max-h-[28rem] max-w-full object-contain transition-transform duration-300" :style="{ transform: `rotate(${scan.rotation}deg)` }" :class="scan.rotation % 180 ? 'max-h-72' : ''" />
          </div>
          <p v-if="isExample" class="mt-3 rounded-lg bg-warnbg px-3 py-2 text-sm text-warn">Bulletin d’exemple fictif, fourni pour essayer la lecture. Il ne sera pas compté dans tes statistiques.</p>
          <div class="mt-4 flex flex-wrap gap-3">
            <button class="btn-gold flex-1" type="button" @click="router.push({ name: 'scanning' })">Lire les notes</button>
            <button class="btn-outline" type="button" @click="rotate"><RotateCw class="size-5" aria-hidden="true" />Pivoter</button>
            <button class="btn-outline" type="button" @click="scan.reset()">Changer d’image</button>
          </div>
        </div>
        <p v-if="error" role="alert" class="mt-3 rounded-lg bg-warnbg px-3 py-2 text-sm text-warn">{{ error }}</p>

        <div class="mt-6 flex flex-wrap gap-3">
          <button class="btn-outline" type="button" :disabled="loadingExample" :aria-busy="loadingExample" @click="useExample"><FlaskConical class="size-5" aria-hidden="true" />{{ loadingExample ? 'Chargement de l’exemple…' : 'Essayer avec un bulletin d’exemple' }}</button>
          <button class="btn-outline" type="button" @click="manual"><PenLine class="size-5" aria-hidden="true" />Saisir à la main</button>
        </div>
      </section>

      <aside class="card h-fit p-5" aria-labelledby="conseils">
        <h2 id="conseils" class="text-lg">Pour une lecture nette</h2>
        <ul class="mt-3 space-y-3 text-sm leading-relaxed text-muted">
          <li v-for="tip in tips" :key="tip" class="flex gap-3"><span class="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />{{ tip }}</li>
        </ul>
        <p class="mt-4 border-t border-line pt-4 text-sm text-muted">La première lecture télécharge le moteur de lecture, quelques Mo. Les suivantes sont plus rapides.</p>
      </aside>
    </div>
  </div>
</template>
