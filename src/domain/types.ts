/** Rectangle en pixels dans l'image redressée (celle montrée à l'élève). */
export interface BBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

export type PeriodId =
  | 'seq1'
  | 'seq2'
  | 'seq3'
  | 'seq4'
  | 'seq5'
  | 'seq6'
  | 'trim1'
  | 'trim2'
  | 'trim3'
  | 'year'

export type AnalysisSource = 'scan' | 'manual' | 'example'

/** Matière validée : les valeurs sont des nombres sûrs, prêts pour le calcul. */
export interface Subject {
  id: string
  name: string
  /** `null` = matière sans note, jamais comptée dans la moyenne. */
  grade: number | null
  scale: number
  /** `null` = coefficient non précisé. */
  coefficient: number | null
}

export interface Analysis {
  id: string
  title: string
  period: PeriodId | null
  /** Jour auquel rattacher l'analyse (AAAA-MM-JJ), modifiable par l'élève. */
  date: string
  createdAt: string
  source: AnalysisSource
  subjects: Subject[]
  /** Moyenne imprimée sur le document, pour comparaison uniquement. */
  printedAverage: PrintedAverage | null
}

export interface PrintedAverage {
  value: number
  scale: number
}

export type RowField = 'name' | 'grade' | 'scale' | 'coefficient'

/** Doute ou correction signalé par la lecture automatique. */
export interface RowAlert {
  field: RowField
  /** `check` demande un coup d'œil, `info` explique une correction sûre. */
  level: 'check' | 'info'
  message: string
  /** Valeur proposée, applicable en un clic. */
  suggestion?: string
}

export interface RowOcrInfo {
  rawText: string
  confidence: number
  bbox?: BBox
  /** note × coefficient retombe sur le total imprimé : lecture recoupée. */
  verified: boolean
  alerts: RowAlert[]
}

/** Ligne en cours d'édition : du texte brut, donc possiblement vide ou invalide. */
export interface DraftRow {
  id: string
  name: string
  grade: string
  scale: string
  coefficient: string
  ocr?: RowOcrInfo
}
