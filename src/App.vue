<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const loading = ref(false)
const failed = ref<string | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
const stop = () => {
  clearTimeout(timer)
  loading.value = false
}
// Les pages sont chargées à la demande : sur une connexion lente, on montre que ça avance.
router.beforeEach(() => {
  failed.value = null
  clearTimeout(timer)
  timer = setTimeout(() => (loading.value = true), 150)
})
router.afterEach(stop)
router.onError((_error, to) => {
  stop()
  failed.value = to.fullPath
})
function retry() {
  const target = failed.value
  failed.value = null
  if (target) void router.push(target)
}
</script>

<template>
  <div v-if="loading" class="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-mint" role="progressbar" aria-label="Chargement de la page">
    <div class="bar h-full w-1/3 bg-accent" />
  </div>
  <p v-if="loading" class="sr-only" role="status">Chargement de la page…</p>
  <div v-if="failed" role="alert" class="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-lg flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4 shadow-soft">
    <p class="min-w-0 flex-1 text-sm">Cette page n’a pas pu être chargée. Vérifie ta connexion puis réessaie.</p>
    <button type="button" class="btn-strong !min-h-11 !px-4 !text-sm" @click="retry">Réessayer</button>
  </div>
  <RouterView />
</template>

<style scoped>
.bar { animation: slide 1.1s ease-in-out infinite; }
@keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
</style>
