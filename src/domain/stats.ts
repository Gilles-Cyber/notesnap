/** Statistiques dérivées de l'historique : fonctions pures. */
import { computeResult, DEFAULT_SCALE } from './grades'
import { fromDayKey } from './format'
import { deburr } from './text'
import type { Analysis } from './types'

export type RangeId = '7d' | '30d' | '3m' | '1y' | 'all'

export const RANGES: { id: RangeId; label: string; days: number | null }[] = [
  { id: '7d', label: '7 jours', days: 7 },
  { id: '30d', label: '30 jours', days: 30 },
  { id: '3m', label: '3 mois', days: 92 },
  { id: '1y', label: '1 an', days: 366 },
  { id: 'all', label: 'Tout', days: null },
]

/** Ordre chronologique ; à date égale, l'ordre de création départage. */
export function sortByDate(analyses: Analysis[]): Analysis[] {
  return [...analyses].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
  )
}

/** Les exemples de démonstration ne comptent jamais dans les statistiques. */
export function realAnalyses(analyses: Analysis[]): Analysis[] {
  return analyses.filter((analysis) => analysis.source !== 'example')
}

export function filterByRange(analyses: Analysis[], range: RangeId, now: Date): Analysis[] {
  const days = RANGES.find((r) => r.id === range)?.days ?? null
  if (days === null) return analyses
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1)
  return analyses.filter((analysis) => fromDayKey(analysis.date) >= start)
}

export interface EvolutionPoint {
  analysis: Analysis
  average: number
}

export function evolution(analyses: Analysis[], scale = DEFAULT_SCALE): EvolutionPoint[] {
  return sortByDate(analyses).flatMap((analysis) => {
    const average = computeResult(analysis.subjects, scale).general
    return average === null ? [] : [{ analysis, average }]
  })
}

export function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length
}

export const subjectKey = (name: string) => deburr(name).replace(/[^a-z0-9]/g, '')

export interface SubjectStat {
  key: string
  name: string
  average: number
  count: number
  /** Écart entre la note la plus récente et la plus ancienne, `null` s'il n'y en a qu'une. */
  trend: number | null
}

/** Moyenne de chaque matière sur la période, de la meilleure à la plus faible. */
export function subjectStats(analyses: Analysis[], scale = DEFAULT_SCALE): SubjectStat[] {
  const groups = new Map<string, { name: string; grades: number[] }>()
  for (const analysis of sortByDate(analyses)) {
    for (const line of computeResult(analysis.subjects, scale).lines) {
      if (line.normalized === null) continue
      const key = subjectKey(line.subject.name)
      const group = groups.get(key) ?? { name: line.subject.name, grades: [] }
      group.name = line.subject.name
      group.grades.push(line.normalized)
      groups.set(key, group)
    }
  }
  return [...groups]
    .map(([key, { name, grades }]) => ({
      key,
      name,
      average: mean(grades)!,
      count: grades.length,
      trend: grades.length > 1 ? grades.at(-1)! - grades[0]! : null,
    }))
    .sort((a, b) => b.average - a.average)
}

export interface ComparisonLine {
  key: string
  name: string
  before: number | null
  after: number | null
  delta: number | null
}

export interface Comparison {
  before: number | null
  after: number | null
  delta: number | null
  lines: ComparisonLine[]
}

/** Compare deux analyses matière par matière, les plus fortes variations en premier. */
export function compareAnalyses(
  before: Analysis,
  after: Analysis,
  scale = DEFAULT_SCALE,
): Comparison {
  const a = computeResult(before.subjects, scale)
  const b = computeResult(after.subjects, scale)
  const lines = new Map<string, ComparisonLine>()

  for (const [side, result] of [['before', a], ['after', b]] as const) {
    for (const { subject, normalized } of result.lines) {
      if (normalized === null) continue
      const key = subjectKey(subject.name)
      const line = lines.get(key) ?? { key, name: subject.name, before: null, after: null, delta: null }
      line[side] = normalized
      if (line.before !== null && line.after !== null) line.delta = line.after - line.before
      lines.set(key, line)
    }
  }

  return {
    before: a.general,
    after: b.general,
    delta: a.general !== null && b.general !== null ? b.general - a.general : null,
    lines: [...lines.values()].sort(
      (x, y) => (y.delta === null ? -1 : Math.abs(y.delta)) - (x.delta === null ? -1 : Math.abs(x.delta)) || x.name.localeCompare(y.name, 'fr'),
    ),
  }
}
