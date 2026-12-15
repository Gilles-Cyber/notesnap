import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import './main.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { useSettingsStore } from './stores/settings'

const app = createApp(App)
app.use(createPinia())
useSettingsStore() // applique le thème dès le démarrage
app.use(router)
app.mount('#app')
