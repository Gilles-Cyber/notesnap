import { describe, expect, it } from 'vitest'
import { compareAnalyses, evolution, filterByRange, mean, realAnalyses, subjectStats } from '../stats'
import type { Analysis, AnalysisSource } from '../types'

const analysis = (
  id: string,
  date: string,
  grades: Record<string, number | null>,
  source: AnalysisSource = 'manual',
): Analysis => ({
  id, title: id, period: null, date, createdAt: `${date}T10:00:00.000Z`, source, printedAverage: null,
  subjects: Object.entries(grades).map(([name, grade]) => ({
    id: `${id}-${name}`, name, grade, scale: 20, coefficient: null,
  })),
})
const ids = (list: Analysis[]) => list.map((a) => a.id)

const first = analysis('a', '2026-01-10', { Mathématiques: 10, Anglais: 14, Histoire: 12 })
const second = analysis('b', '2026-03-04', { MATHEMATIQUES: 15, Anglais: 13, Chimie: 8 })

describe('statistiques', () => {
  it('realAnalyses exclut les exemples', () => {
    const list = [first, analysis('ex', '2026-01-11', {}, 'example'), analysis('s', '2026-01-12', {}, 'scan')]
    expect(ids(realAnalyses(list))).toEqual(['a', 's'])
  })

  it('filterByRange inclut le premier jour de la période', () => {
    const now = new Date(2026, 2, 10, 18)
    const dayBefore = analysis('c', '2026-03-03', {})
    const list = [first, dayBefore, second]
    expect(ids(filterByRange(list, '7d', now))).toEqual(['b'])
    expect(ids(filterByRange(list, '30d', now))).toEqual(['c', 'b'])
    expect(ids(filterByRange(list, '3m', now))).toEqual(['a', 'c', 'b'])
    expect(filterByRange(list, 'all', now)).toHaveLength(3)
  })

  it('evolution trie par date et saute les analyses sans note', () => {
    const points = evolution([second, analysis('vide', '2026-02-01', { SVT: null }), first])
    expect(points.map((p) => p.analysis.id)).toEqual(['a', 'b'])
    expect(points.map((p) => p.average)).toEqual([12, 12])
  })

  it('mean renvoie null sans valeur', () => {
    expect(mean([])).toBeNull()
    expect(mean([10, 15])).toBe(12.5)
  })

  it('subjectStats regroupe malgré accents et casse, de la meilleure à la plus faible', () => {
    const stats = subjectStats([second, first])
    expect(stats).toHaveLength(4)
    expect(stats[0]).toMatchObject({ name: 'Anglais', average: 13.5, count: 2, trend: -1 })
    expect(stats[1]).toMatchObject({ name: 'MATHEMATIQUES', average: 12.5, count: 2, trend: 5 })
    expect(stats.at(-1)).toMatchObject({ name: 'Chimie', average: 8, count: 1, trend: null })
  })

  it('compareAnalyses calcule les écarts, les plus fortes variations d’abord', () => {
    const result = compareAnalyses(first, second)
    expect(result).toMatchObject({ before: 12, after: 12, delta: 0 })
    expect(result.lines).toHaveLength(4)
    expect(result.lines[0]).toMatchObject({ name: 'Mathématiques', before: 10, after: 15, delta: 5 })
    expect(result.lines.find((l) => l.name === 'Anglais')?.delta).toBe(-1)
    expect(result.lines.find((l) => l.name === 'Histoire')).toMatchObject({ before: 12, after: null, delta: null })
    expect(result.lines.find((l) => l.name === 'Chimie')).toMatchObject({ before: null, after: 8, delta: null })
  })
})
