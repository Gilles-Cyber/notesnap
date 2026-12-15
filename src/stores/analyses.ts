import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { realAnalyses, sortByDate } from '@/domain/stats'
import type { Analysis, Subject } from '@/domain/types'
import { readJson, writeJson } from '@/services/storage'

const KEY = 'notesnap:analyses'

const isNumberOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v))
function isSubject(v: unknown): v is Subject {
  const s = v as Subject
  return (
    !!s && typeof s.id === 'string' && typeof s.name === 'string' && isNumberOrNull(s.grade) &&
    typeof s.scale === 'number' && s.scale > 0 && isNumberOrNull(s.coefficient)
  )
}
export function isAnalysis(v: unknown): v is Analysis {
  const a = v as Analysis
  return (
    !!a && typeof a.id === 'string' && typeof a.title === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(a.date) && typeof a.createdAt === 'string' &&
    ['scan', 'manual', 'example'].includes(a.source) &&
    Array.isArray(a.subjects) && a.subjects.every(isSubject)
  )
}

export const useAnalysesStore = defineStore('analyses', () => {
  const stored = readJson<unknown>(KEY, [])
  const items = ref<Analysis[]>(Array.isArray(stored) ? stored.filter(isAnalysis) : [])

  /** Les plus récentes d'abord. */
  const recent = computed(() => sortByDate(items.value).reverse())
  /** Sans les exemples : seule base des statistiques. */
  const real = computed(() => realAnalyses(recent.value))

  const persist = (next: Analysis[]) => {
    const ok = writeJson(KEY, next)
    if (ok) items.value = next
    return ok
  }
  const get = (id: string) => items.value.find((a) => a.id === id)
  /** Ajoute ou remplace. `false` si l'appareil refuse l'écriture. */
  const save = (analysis: Analysis) =>
    persist([...items.value.filter((a) => a.id !== analysis.id), analysis])
  const remove = (id: string) => persist(items.value.filter((a) => a.id !== id))
  const clear = () => persist([])

  const exportJson = () =>
    JSON.stringify({ app: 'notesnap', version: 1, analyses: items.value }, null, 2)
  /** Fusionne une sauvegarde ; renvoie le nombre d'analyses importées, lève une erreur si illisible. */
  function importJson(text: string): number {
    const data = JSON.parse(text) as { app?: string; analyses?: unknown[] }
    if (data?.app !== 'notesnap' || !Array.isArray(data.analyses)) {
      throw new Error('Ce fichier n’est pas une sauvegarde NoteSnap')
    }
    const incoming = data.analyses.filter(isAnalysis)
    const ids = new Set(incoming.map((a) => a.id))
    if (!persist([...items.value.filter((a) => !ids.has(a.id)), ...incoming])) {
      throw new Error('Stockage refusé par le navigateur')
    }
    return incoming.length
  }
  return { items, recent, real, get, save, remove, clear, exportJson, importJson }
})
