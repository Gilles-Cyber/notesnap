/**
 * Calcul des moyennes : fonctions pures, sans Vue ni stockage.
 * Toute note est ramenée sur une échelle commune avant d'être additionnée.
 */
import type { DraftRow, RowField, Subject } from './types'

export const DEFAULT_SCALE = 20
export const MAX_SCALE = 1000
export const MAX_COEFFICIENT = 100

/** Mentions qui signifient « pas de note » sur un bulletin. */
const NO_GRADE = /^(abs(ent|ente|ence)?|disp(ens[ée]e?)?|nc|nn|n\.?\s?[ca]\.?|non not[ée]e?|[-–—_.]+)$/i

export type ParsedNumber =
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'value'; value: number }

/** Accepte « 12,5 », « 12.5 », les espaces, et considère « abs » ou « - » comme une absence de note. */
export function parseNumber(input: string): ParsedNumber {
  const text = input.replace(/[\s  ]/g, '').replace(',', '.')
  if (text === '' || NO_GRADE.test(input.trim())) return { kind: 'empty' }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) return { kind: 'invalid' }
  return { kind: 'value', value: Number(text) }
}

/** Sépare « 15/20 » en note et barème ; renvoie `null` si ce n'est pas une fraction. */
export function splitFraction(input: string): { grade: string; scale: string } | null {
  const match = input.match(/^\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*$/)
  return match ? { grade: match[1]!, scale: match[2]! } : null
}

export type RowErrors = Partial<Record<RowField, string>>

export interface RowValidation {
  /** Ligne laissée entièrement vide : ignorée sans erreur. */
  blank: boolean
  errors: RowErrors
  subject: Subject | null
}

export function validateRow(row: DraftRow): RowValidation {
  const name = row.name.trim()
  const grade = parseNumber(row.grade)
  const scale = parseNumber(row.scale)
  const coefficient = parseNumber(row.coefficient)

  if (name === '' && grade.kind === 'empty' && coefficient.kind === 'empty') {
    return { blank: true, errors: {}, subject: null }
  }

  const errors: RowErrors = {}
  if (name === '') errors.name = 'Indique le nom de la matière'

  const scaleValue = scale.kind === 'value' ? scale.value : DEFAULT_SCALE
  if (scale.kind === 'invalid' || scaleValue <= 0 || scaleValue > MAX_SCALE) {
    errors.scale = `Barème entre 1 et ${MAX_SCALE}`
  }

  if (grade.kind === 'invalid') errors.grade = 'Ce n’est pas un nombre'
  else if (grade.kind === 'value' && grade.value < 0) errors.grade = 'Une note ne peut pas être négative'
  else if (grade.kind === 'value' && !errors.scale && grade.value > scaleValue) {
    errors.grade = `La note dépasse le barème (${formatPlain(scaleValue)})`
  }

  if (coefficient.kind === 'invalid') errors.coefficient = 'Ce n’est pas un nombre'
  else if (
    coefficient.kind === 'value' &&
    (coefficient.value <= 0 || coefficient.value > MAX_COEFFICIENT)
  ) {
    errors.coefficient = `Coefficient entre 0,1 et ${MAX_COEFFICIENT}`
  }

  if (Object.keys(errors).length > 0) return { blank: false, errors, subject: null }

  return {
    blank: false,
    errors,
    subject: {
      id: row.id,
      name,
      grade: grade.kind === 'value' ? grade.value : null,
      scale: scaleValue,
      coefficient: coefficient.kind === 'value' ? coefficient.value : null,
    },
  }
}

/** Ramène une note d'un barème à un autre : 7/10 devient 14/20. */
export function normalizeGrade(grade: number, scale: number, target = DEFAULT_SCALE): number {
  if (!Number.isFinite(grade) || !Number.isFinite(scale) || scale <= 0) return Number.NaN
  return (grade / scale) * target
}

export interface ResultLine {
  subject: Subject
  /** Note ramenée sur l'échelle du résultat, `null` si la matière n'est pas comptée. */
  normalized: number | null
  /** Coefficient réellement appliqué. */
  coefficient: number
  /** note normalisée × coefficient */
  points: number
  /** Part de la matière dans le total des coefficients, de 0 à 1. */
  share: number
}

export interface GradeResult {
  scale: number
  /** Moyenne à retenir : pondérée dès qu'un coefficient existe, simple sinon. */
  general: number | null
  mode: 'weighted' | 'simple'
  weighted: number | null
  simple: number | null
  totalPoints: number
  totalCoefficients: number
  gradedCount: number
  /** Matières sans note ou inexploitables, exclues du calcul. */
  ignoredCount: number
  /** Matières notées sans coefficient alors que d'autres en ont : comptées avec 1. */
  assumedCoefficientCount: number
  lines: ResultLine[]
}

function isUsable(subject: Subject): subject is Subject & { grade: number } {
  return (
    subject.grade !== null &&
    Number.isFinite(subject.grade) &&
    Number.isFinite(subject.scale) &&
    subject.scale > 0 &&
    subject.grade >= 0 &&
    subject.grade <= subject.scale &&
    (subject.coefficient === null ||
      (Number.isFinite(subject.coefficient) && subject.coefficient > 0))
  )
}

export function computeResult(subjects: Subject[], target = DEFAULT_SCALE): GradeResult {
  const usable = subjects.filter(isUsable)
  const hasCoefficients = usable.some((s) => s.coefficient !== null)
  const totalCoefficients = usable.reduce((sum, s) => sum + (s.coefficient ?? 1), 0)

  let totalPoints = 0
  let simpleSum = 0
  const lines = subjects.map<ResultLine>((subject) => {
    if (!isUsable(subject)) {
      return { subject, normalized: null, coefficient: 0, points: 0, share: 0 }
    }
    const normalized = normalizeGrade(subject.grade, subject.scale, target)
    const coefficient = subject.coefficient ?? 1
    totalPoints += normalized * coefficient
    simpleSum += normalized
    return {
      subject,
      normalized,
      coefficient,
      points: normalized * coefficient,
      share: coefficient / totalCoefficients,
    }
  })

  const simple = usable.length > 0 ? simpleSum / usable.length : null
  const weighted = hasCoefficients ? totalPoints / totalCoefficients : null

  return {
    scale: target,
    general: weighted ?? simple,
    mode: hasCoefficients ? 'weighted' : 'simple',
    weighted,
    simple,
    totalPoints,
    totalCoefficients,
    gradedCount: usable.length,
    ignoredCount: subjects.length - usable.length,
    assumedCoefficientCount: hasCoefficients
      ? usable.filter((s) => s.coefficient === null).length
      : 0,
    lines,
  }
}

/** Arrondi au centième sans le piège binaire (1,005 donne bien 1,01). */
export function roundGrade(value: number): number {
  return Math.round((value + Number.EPSILON * Math.sign(value) * 10) * 100) / 100
}

export interface Appreciation {
  label: string
  message: string
  level: 'excellent' | 'good' | 'fair' | 'low'
}

const APPRECIATIONS: [threshold: number, Appreciation][] = [
  [18, { label: 'Excellent', message: 'Un niveau rare. Garde exactement ce rythme.', level: 'excellent' }],
  [16, { label: 'Très bien', message: 'Très solide. Continue sur cette lancée.', level: 'excellent' }],
  [14, { label: 'Bien', message: 'Du bon travail, avec encore de la marge.', level: 'good' }],
  [12, { label: 'Assez bien', message: 'La base est là. Vise une matière à fort coefficient.', level: 'good' }],
  [10, { label: 'Passable', message: 'La moyenne est atteinte. Consolide-la.', level: 'fair' }],
  [8, { label: 'Insuffisant', message: 'La moyenne n’est pas loin. Commence par les gros coefficients.', level: 'low' }],
  [0, { label: 'Faible', message: 'Choisis deux matières et travaille-les d’abord.', level: 'low' }],
]

/** Appréciation indicative, calée sur les mentions usuelles sur 20. */
export function appreciate(average: number, scale = DEFAULT_SCALE): Appreciation {
  const onTwenty = roundGrade(normalizeGrade(average, scale, 20))
  return (APPRECIATIONS.find(([threshold]) => onTwenty >= threshold) ?? APPRECIATIONS.at(-1)!)[1]
}

function formatPlain(value: number): string {
  return String(value).replace('.', ',')
}
