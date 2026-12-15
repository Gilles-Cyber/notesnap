import { defineStore } from 'pinia'
import { computed, reactive, toRefs, watch } from 'vue'
import type { OcrLanguage } from '@/ocr/types'
import { readJson, writeJson } from '@/services/storage'

export interface Settings {
  firstName: string
  className: string
  school: string
  theme: 'system' | 'light' | 'dark'
  ocrLanguage: OcrLanguage | 'both'
  /** Échelle d'affichage des moyennes et barème par défaut des nouvelles lignes. */
  scale: 10 | 20 | 100
}
const KEY = 'notesnap:settings'
export const DEFAULTS: Settings = {
  firstName: '',
  className: '',
  school: '',
  theme: 'light',
  ocrLanguage: 'fra',
  scale: 20,
}

export const useSettingsStore = defineStore('settings', () => {
  const state = reactive<Settings>({ ...DEFAULTS, ...readJson<Partial<Settings>>(KEY, {}) })
  const languages = computed<OcrLanguage[]>(() =>
    state.ocrLanguage === 'both' ? ['fra', 'eng'] : [state.ocrLanguage],
  )
  const media =
    typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
  function applyTheme() {
    const dark = state.theme === 'dark' || (state.theme === 'system' && !!media?.matches)
    document.documentElement.classList.toggle('dark', dark)
  }
  media?.addEventListener('change', applyTheme)
  watch(state, () => (writeJson(KEY, state), applyTheme()), { deep: true })
  applyTheme()
  function reset() {
    Object.assign(state, DEFAULTS)
  }
  return { ...toRefs(state), languages, reset }
})
