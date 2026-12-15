import { computed, ref } from 'vue'

/** Événement non standard (Chrome, Edge, Android) : le navigateur propose d'installer l'application. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const deferred = ref<InstallPromptEvent | null>(null)
const installed = ref(false)

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred.value = event as InstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installed.value = true
    deferred.value = null
  })
}

/** Le bouton n'existe que si le navigateur permet réellement l'installation. */
export function useInstall() {
  const canInstall = computed(() => deferred.value !== null && !installed.value)
  async function install() {
    const event = deferred.value
    if (!event) return
    deferred.value = null // l'événement ne sert qu'une fois
    await event.prompt()
    const { outcome } = await event.userChoice
    installed.value = outcome === 'accepted'
  }
  return { canInstall, install }
}
