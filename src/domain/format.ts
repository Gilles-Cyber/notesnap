import { roundGrade } from './grades'
import type { Analysis, PeriodId } from './types'

const twoDecimals = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const compact = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, useGrouping: false })

/** Moyennes : toujours deux décimales (« 15,80 »). */
export function formatAverage(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '–' : twoDecimals.format(roundGrade(value))
}

/** Notes, barèmes et coefficients : sans zéros inutiles (« 16,5 », « 20 »). */
export function formatNumber(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '' : compact.format(roundGrade(value))
}

export function formatDelta(value: number): string {
  const rounded = roundGrade(value)
  if (rounded === 0) return '='
  return `${rounded > 0 ? '+' : '−'}${twoDecimals.format(Math.abs(rounded))}`
}

/** AAAA-MM-JJ dans le fuseau de l'élève (toISOString basculerait au jour précédent ou suivant). */
export function toDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function fromDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1)
}

const longDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })

export const formatDay = (key: string) => longDate.format(fromDayKey(key))
export const formatShortDay = (key: string) => shortDate.format(fromDayKey(key))

export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: 'seq1', label: 'Séquence 1' },
  { id: 'seq2', label: 'Séquence 2' },
  { id: 'trim1', label: '1er trimestre' },
  { id: 'seq3', label: 'Séquence 3' },
  { id: 'seq4', label: 'Séquence 4' },
  { id: 'trim2', label: '2e trimestre' },
  { id: 'seq5', label: 'Séquence 5' },
  { id: 'seq6', label: 'Séquence 6' },
  { id: 'trim3', label: '3e trimestre' },
  { id: 'year', label: 'Année complète' },
]

export function periodLabel(id: PeriodId | null): string | null {
  return PERIODS.find((period) => period.id === id)?.label ?? null
}

/** Nom affiché d'une analyse : titre saisi, sinon période, sinon date. */
export function analysisName(analysis: Pick<Analysis, 'title' | 'period' | 'date'>): string {
  return (
    analysis.title.trim() ||
    periodLabel(analysis.period) ||
    `Analyse du ${formatShortDay(analysis.date)}`
  )
}

/** « 2 matières notées » : par défaut chaque mot prend son « s » (sauf s'il en a déjà un). */
const pluralize = (phrase: string) =>
  phrase.split(' ').map((w) => (/[sxz]$/.test(w) ? w : `${w}s`)).join(' ')

export function plural(count: number, singular: string, pluralForm = pluralize(singular)): string {
  return `${count} ${count > 1 ? pluralForm : singular}`
}
