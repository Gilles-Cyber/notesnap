import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import './main.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { useSettingsStore } from './stores/settings'
import './composables/useInstall' // capte l'invitation à installer avant l'affichage de l'app

const app = createApp(App)
app.use(createPinia())
useSettingsStore() // applique le thème dès le démarrage
app.use(router)
app.mount('#app')

// Hors connexion : seulement en production (en développement, le cache gênerait le rechargement à chaud).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}
