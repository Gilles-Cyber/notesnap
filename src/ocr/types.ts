import type { BBox, PeriodId, PrintedAverage, RowAlert } from '@/domain/types'

/**
 * Contrat entre l'application et un moteur de lecture.
 * Pour en brancher un autre : implémenter `OcrProvider` et l'ajouter dans `registry.ts`.
 */
export interface OcrProvider {
  readonly id: string
  readonly label: string
  /** `true` si l'image ne quitte jamais l'appareil. */
  readonly runsLocally: boolean
  recognize(request: OcrRequest): Promise<OcrOutput>
  /** Prépare le moteur à l'avance (optionnel), pour que la lecture démarre sans attente. */
  warmUp?(languages: OcrLanguage[]): void
}

export type OcrLanguage = 'fra' | 'eng'

export interface OcrRequest {
  /** Image nettoyée (contraste, traits du tableau effacés), en PNG. */
  image: Blob
  /** Variante noir et blanc, pour une seconde tentative. */
  binarized: Blob
  /** Photo redressée en couleurs, utile à un modèle multimodal. */
  original: Blob
  languages: OcrLanguage[]
  onProgress(progress: OcrProgress): void
  signal?: AbortSignal
}

/** Un moteur classique renvoie des mots positionnés ; un modèle multimodal peut renvoyer le tableau. */
export type OcrOutput =
  | { kind: 'words'; document: OcrDocument }
  | { kind: 'table'; report: ParsedReport }

export interface OcrWord {
  text: string
  /** De 0 à 100. */
  confidence: number
  bbox: BBox
}
export interface OcrLine {
  words: OcrWord[]
  bbox: BBox
}
export interface OcrDocument {
  text: string
  confidence: number
  lines: OcrLine[]
}

export type OcrStage = 'prepare' | 'download' | 'init' | 'recognize' | 'parse'
export interface OcrProgress {
  stage: OcrStage
  /** Avancement de l'étape, de 0 à 1. */
  ratio: number
}

export interface ParsedRow {
  name: string
  grade: number | null
  scale: number | null
  coefficient: number | null
  /** Total « note × coefficient » imprimé, s'il a été lu. */
  total: number | null
  rawText: string
  confidence: number
  bbox?: BBox
  /** note × coefficient retombe sur le total imprimé. */
  verified: boolean
  alerts: RowAlert[]
}
export interface ParsedReport {
  rows: ParsedRow[]
  printedAverage: PrintedAverage | null
  period: PeriodId | null
  scale: number | null
  hasHeader: boolean
  /** Nom lu sous « Nom », « Élève »… avant le tableau, à faire vérifier. */
  studentName?: string | null
}

export type OcrErrorCode = 'no-table' | 'unreadable-image' | 'network' | 'engine' | 'cancelled'
export class OcrError extends Error {
  readonly code: OcrErrorCode
  constructor(code: OcrErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'OcrError'
    this.code = code
  }
}
