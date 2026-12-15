import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { formatNumber, toDayKey } from '@/domain/format'
import { validateRow } from '@/domain/grades'
import type { Analysis, AnalysisSource, DraftRow, PeriodId, PrintedAverage } from '@/domain/types'
import type { ParsedReport } from '@/ocr/types'
import { useSettingsStore } from './settings'

const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

/** Analyse en cours, de la photo au résultat. Rien n'est conservé tant que l'élève n'enregistre pas. */
export const useScanStore = defineStore('scan', () => {
  const settings = useSettingsStore()
  const file = shallowRef<Blob | null>(null)
  const rotation = ref<0 | 90 | 180 | 270>(0)
  /** URL locale de la photo redressée, affichée pendant la vérification. */
  const photoUrl = ref<string | null>(null)
  const rows = ref<DraftRow[]>([])
  const title = ref('')
  const period = ref<PeriodId | null>(null)
  const date = ref(toDayKey(new Date()))
  const source = ref<AnalysisSource>('manual')
  const printedAverage = ref<PrintedAverage | null>(null)
  /** Le nom du champ « Nom » vient de la lecture du bulletin : à faire vérifier. */
  const nameRead = ref(false)
  /** Qui a lu la photo : le navigateur (par défaut) ou une IA externe, sur demande de l'élève. */
  const readBy = ref<'local' | 'cloud'>('local')
  const editing = shallowRef<Analysis | null>(null)
  const result = shallowRef<Analysis | null>(null)

  const validations = computed(() => rows.value.map(validateRow))
  const subjects = computed(() => validations.value.flatMap((v) => (v.subject ? [v.subject] : [])))
  const hasErrors = computed(() => validations.value.some((v) => Object.keys(v.errors).length > 0))
  const canCompute = computed(
    () => !hasErrors.value && subjects.value.some((s) => s.grade !== null),
  )

  const emptyRow = (): DraftRow => ({
    id: uid(), name: '', grade: '', scale: String(settings.scale), coefficient: '',
  })
  function reset() {
    if (photoUrl.value) URL.revokeObjectURL(photoUrl.value)
    file.value = null
    rotation.value = 0
    photoUrl.value = null
    rows.value = []
    title.value = ''
    period.value = null
    date.value = toDayKey(new Date())
    source.value = 'manual'
    printedAverage.value = null
    nameRead.value = false
    readBy.value = 'local'
    editing.value = null
    result.value = null
  }
  function setFile(blob: Blob, from: AnalysisSource) {
    reset()
    file.value = blob
    source.value = from
    if (from === 'example') title.value = 'Exemple de bulletin'
  }
  function startManual() {
    reset()
    rows.value = [emptyRow(), emptyRow(), emptyRow()]
  }
  function loadReport(report: ParsedReport, photo: Blob, via: 'local' | 'cloud' = 'local') {
    readBy.value = via
    if (photoUrl.value) URL.revokeObjectURL(photoUrl.value)
    photoUrl.value = URL.createObjectURL(photo)
    period.value = report.period
    printedAverage.value = report.printedAverage
    if (!title.value && report.studentName) {
      title.value = report.studentName
      nameRead.value = true
    }
    rows.value = report.rows.map((row) => ({
      id: uid(),
      name: row.name,
      grade: formatNumber(row.grade),
      scale: formatNumber(row.scale ?? report.scale ?? settings.scale),
      coefficient: formatNumber(row.coefficient),
      ocr: {
        rawText: row.rawText, confidence: row.confidence, bbox: row.bbox,
        verified: row.verified, alerts: row.alerts,
      },
    }))
  }
  function edit(analysis: Analysis) {
    reset()
    editing.value = analysis
    title.value = analysis.title
    period.value = analysis.period
    date.value = analysis.date
    source.value = analysis.source
    printedAverage.value = analysis.printedAverage
    rows.value = analysis.subjects.map((s) => ({
      id: s.id, name: s.name, grade: formatNumber(s.grade), scale: formatNumber(s.scale),
      coefficient: formatNumber(s.coefficient),
    }))
  }
  function addRow() {
    const row = emptyRow()
    rows.value.push(row)
    return row
  }
  function removeRow(id: string) {
    rows.value = rows.value.filter((row) => row.id !== id)
  }
  /** Fige le tableau vérifié en une analyse prête à afficher et à enregistrer. */
  function compute(): Analysis | null {
    if (!canCompute.value) return null
    result.value = {
      id: editing.value?.id ?? result.value?.id ?? uid(),
      title: title.value.trim(),
      period: period.value,
      date: date.value || toDayKey(new Date()),
      createdAt: editing.value?.createdAt ?? new Date().toISOString(),
      source: source.value,
      subjects: subjects.value,
      printedAverage: printedAverage.value,
    }
    return result.value
  }
  return {
    file, rotation, photoUrl, rows, title, period, date, source, printedAverage, nameRead, readBy, editing, result,
    validations, subjects, hasErrors, canCompute,
    reset, setFile, startManual, loadReport, edit, addRow, removeRow, compute,
  }
})
