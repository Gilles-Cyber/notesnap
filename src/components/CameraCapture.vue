<script setup lang="ts">
import { Camera, X } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { sharpness } from '@/ocr/sharpness'

const emit = defineEmits<{ capture: [blob: Blob]; close: [] }>()

const video = ref<HTMLVideoElement>()
const shutter = ref<HTMLButtonElement>()
const state = ref<'starting' | 'ready' | 'busy' | 'error'>('starting')
const message = ref('')
let stream: MediaStream | null = null
let gone = false

const FRAMES = 5
const FRAME_GAP_MS = 110
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function stop() {
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
}
function fail(text: string) {
  state.value = 'error'
  message.value = text
}

async function start() {
  if (!navigator.mediaDevices?.getUserMedia) {
    return fail('Ce navigateur ne permet pas d’ouvrir la caméra ici. Ferme et utilise « Prendre une photo ».')
  }
  try {
    const opened = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    })
    if (gone) return opened.getTracks().forEach((track) => track.stop())
    stream = opened
    const el = video.value!
    el.srcObject = opened
    await el.play()
    state.value = 'ready'
    shutter.value?.focus()
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ''
    fail(
      name === 'NotAllowedError'
        ? 'L’accès à la caméra est refusé. Autorise-le dans les réglages du navigateur, ou ferme et utilise « Prendre une photo ».'
        : name === 'NotFoundError'
          ? 'Aucune caméra trouvée sur cet appareil.'
          : 'La caméra n’a pas pu démarrer. Ferme et utilise « Prendre une photo ».',
    )
  }
}

/** Prend plusieurs images à la suite et garde la plus nette : une main qui bouge ne gâche pas la lecture. */
async function capture() {
  const el = video.value
  if (!el || state.value !== 'ready' || !el.videoWidth) return
  state.value = 'busy'
  const width = el.videoWidth
  const height = el.videoHeight
  const full = document.createElement('canvas')
  full.width = width
  full.height = height
  const small = document.createElement('canvas')
  small.width = 640
  small.height = Math.max(2, Math.round((640 * height) / width))
  const fullContext = full.getContext('2d')
  const smallContext = small.getContext('2d', { willReadFrequently: true })
  if (!fullContext || !smallContext) return fail('La capture a échoué. Réessaie.')

  let best: { score: number; blob: Blob } | null = null
  for (let i = 0; i < FRAMES; i++) {
    fullContext.drawImage(el, 0, 0, width, height)
    smallContext.drawImage(full, 0, 0, small.width, small.height)
    const { data } = smallContext.getImageData(0, 0, small.width, small.height)
    const gray = new Uint8ClampedArray(small.width * small.height)
    for (let p = 0; p < gray.length; p++) {
      gray[p] = (data[p * 4]! * 77 + data[p * 4 + 1]! * 150 + data[p * 4 + 2]! * 29) >> 8
    }
    const score = sharpness(gray, small.width, small.height)
    if (!best || score > best.score) {
      const blob = await new Promise<Blob | null>((resolve) => full.toBlob(resolve, 'image/jpeg', 0.92))
      if (blob) best = { score, blob }
    }
    if (i < FRAMES - 1) await wait(FRAME_GAP_MS)
  }
  if (!best) return fail('La capture a échoué. Réessaie.')
  stop()
  emit('capture', best.blob)
}

const onKey = (event: KeyboardEvent) => event.key === 'Escape' && emit('close')
onMounted(() => {
  window.addEventListener('keydown', onKey)
  void start()
})
onBeforeUnmount(() => {
  gone = true
  window.removeEventListener('keydown', onKey)
  stop()
})
</script>

<template>
  <div class="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Filmer le bulletin">
    <div class="relative min-h-0 flex-1">
      <video ref="video" class="size-full object-contain" playsinline muted autoplay aria-label="Aperçu de la caméra" />
      <div v-if="state === 'ready' || state === 'busy'" class="pointer-events-none absolute inset-[6%] rounded-2xl border-2 border-dashed border-white/70" aria-hidden="true" />
      <button type="button" class="absolute left-3 top-3 grid size-12 place-items-center rounded-full bg-black/55 hover:bg-black/75" aria-label="Fermer la caméra" @click="emit('close')">
        <X class="size-6" aria-hidden="true" />
      </button>
      <p v-if="state === 'starting'" class="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center" role="status">Ouverture de la caméra…</p>
      <p v-if="state === 'error'" class="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center" role="alert">{{ message }}</p>
    </div>
    <div class="flex flex-col items-center gap-3 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
      <p class="text-center text-sm text-white/85" role="status">
        {{ state === 'busy' ? 'Capture en cours, ne bouge pas…' : 'Cadre tout le tableau dans le trait pointillé, puis appuie.' }}
      </p>
      <button
        ref="shutter" type="button" :disabled="state !== 'ready'"
        class="grid size-20 place-items-center rounded-full border-4 border-white bg-gold text-forest transition-transform active:scale-95 disabled:opacity-40"
        aria-label="Capturer le bulletin" @click="capture"
      >
        <Camera class="size-8" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
