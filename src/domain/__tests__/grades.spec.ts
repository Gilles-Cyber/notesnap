import { describe, expect, it } from 'vitest'
import { computeResult, normalizeGrade, parseNumber, roundGrade, validateRow } from '../grades'
import type { DraftRow, Subject } from '../types'

let id = 0
const subject = (grade: number | null, coefficient: number | null = null, scale = 20): Subject => ({
  id: String(++id), name: `Matière ${id}`, grade, scale, coefficient,
})
const row = (patch: Partial<DraftRow> = {}): DraftRow => ({
  id: 'r', name: 'Maths', grade: '12', scale: '20', coefficient: '2', ...patch,
})

describe('computeResult', () => {
  it('calcule la moyenne pondérée de référence : 15,80', () => {
    const result = computeResult([
      subject(16.5, 4), subject(15, 3), subject(17, 2), subject(14.5, 4), subject(17, 2),
    ])
    expect(result.mode).toBe('weighted')
    expect(result.totalPoints).toBeCloseTo(237)
    expect(result.totalCoefficients).toBe(15)
    expect(result.general).toBeCloseTo(15.8)
    expect(result.lines.reduce((sum, l) => sum + l.share, 0)).toBeCloseTo(1)
  })

  it('fait une moyenne simple sans aucun coefficient', () => {
    const result = computeResult([subject(10), subject(15)])
    expect(result.mode).toBe('simple')
    expect(result.weighted).toBeNull()
    expect(result.general).toBeCloseTo(12.5)
    expect(result.assumedCoefficientCount).toBe(0)
  })

  it('mélange les barèmes 10, 20 et 100', () => {
    const subjects = [subject(7, 1, 10), subject(14, 1, 20), subject(70, 1, 100)]
    expect(computeResult(subjects).general).toBeCloseTo(14)
    expect(computeResult(subjects, 100).general).toBeCloseTo(70)
  })

  it('compte un coefficient manquant pour 1', () => {
    const result = computeResult([subject(10, 3), subject(18)])
    expect(result.general).toBeCloseTo(12)
    expect(result.assumedCoefficientCount).toBe(1)
  })

  it('ignore une matière sans note mais compte un zéro', () => {
    const result = computeResult([subject(12, 2), subject(null, 5)])
    expect(result.general).toBeCloseTo(12)
    expect(result.ignoredCount).toBe(1)
    expect(computeResult([subject(12), subject(0)]).general).toBeCloseTo(6)
  })

  it('écarte les valeurs invalides', () => {
    const result = computeResult([
      subject(14, 2), subject(25, 2), subject(-1, 2), subject(Number.NaN, 2), subject(12, 0), subject(5, 1, 0),
    ])
    expect(result.gradedCount).toBe(1)
    expect(result.ignoredCount).toBe(5)
    expect(result.general).toBeCloseTo(14)
  })

  it('renvoie null sans aucune note', () => {
    expect(computeResult([]).general).toBeNull()
    expect(computeResult([subject(null, 2)]).general).toBeNull()
  })
})

describe('roundGrade et normalizeGrade', () => {
  it('arrondit au centième', () => {
    expect(roundGrade(1.005)).toBe(1.01)
    expect(roundGrade(15.804)).toBe(15.8)
    expect(roundGrade(0)).toBe(0)
  })
  it('convertit les barèmes et refuse un barème nul', () => {
    expect(normalizeGrade(7, 10)).toBeCloseTo(14)
    expect(normalizeGrade(7, 0)).toBeNaN()
  })
})

describe('parseNumber', () => {
  it.each([['12,5', 12.5], ['12.5', 12.5], [' 14 ', 14], ['0', 0], ['-2', -2]])('lit « %s »', (text, value) => {
    expect(parseNumber(text)).toEqual({ kind: 'value', value })
  })
  it.each(['', '  ', '-', 'abs', 'Absent', 'NC'])('traite « %s » comme une absence de note', (text) => {
    expect(parseNumber(text)).toEqual({ kind: 'empty' })
  })
  it.each(['douze', '12..5', '1e3', '15/20'])('refuse « %s »', (text) => {
    expect(parseNumber(text)).toEqual({ kind: 'invalid' })
  })
})

describe('validateRow', () => {
  it('produit une matière propre', () => {
    expect(validateRow(row({ name: ' Maths ', grade: '12,5' }))).toEqual({
      blank: false,
      errors: {},
      subject: { id: 'r', name: 'Maths', grade: 12.5, scale: 20, coefficient: 2 },
    })
  })
  it('ignore une ligne vide', () => {
    const result = validateRow(row({ name: '', grade: '', coefficient: '' }))
    expect(result).toEqual({ blank: true, errors: {}, subject: null })
  })
  it('accepte une note et un coefficient absents, barème 20 par défaut', () => {
    expect(validateRow(row({ grade: 'abs', coefficient: '', scale: '' })).subject).toMatchObject({
      grade: null, coefficient: null, scale: 20,
    })
  })
  it.each([
    ['name', { name: ' ' }],
    ['grade', { grade: '21' }],
    ['grade', { grade: '-1' }],
    ['grade', { grade: 'x' }],
    ['scale', { scale: '0' }],
    ['coefficient', { coefficient: '0' }],
    ['coefficient', { coefficient: '101' }],
  ] as const)('signale une erreur sur %s', (field, patch) => {
    const result = validateRow(row(patch))
    expect(result.subject).toBeNull()
    expect(Object.keys(result.errors)).toEqual([field])
  })
})
