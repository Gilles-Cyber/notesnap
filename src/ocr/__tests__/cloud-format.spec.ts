import { describe, expect, it } from 'vitest'
import { toParsedReport } from '../cloud-format'

describe('toParsedReport (réponse de la lecture par IA)', () => {
  it('convertit une réponse complète', () => {
    const report = toParsedReport({
      eleve: '  Marie   Ngono ',
      periode: 'trim2',
      bareme: 20,
      moyenne: { valeur: 14.5, bareme: 20 },
      matieres: [
        { nom: 'Mathématiques', note: 16.5, bareme: null, coefficient: 4, lu: 'Maths 16,5 4' },
        { nom: 'SVT', note: 17, bareme: 20, coefficient: 2, lu: '' },
      ],
    })
    expect(report.studentName).toBe('Marie Ngono')
    expect(report.period).toBe('trim2')
    expect(report.scale).toBe(20)
    expect(report.printedAverage).toEqual({ value: 14.5, scale: 20 })
    expect(report.rows).toHaveLength(2)
    expect(report.rows[0]).toMatchObject({ name: 'Mathématiques', grade: 16.5, scale: 20, coefficient: 4, verified: false })
    expect(report.rows.every((row) => row.alerts.length === 0)).toBe(true)
  })

  it('signale une note illisible et une note au-dessus du barème', () => {
    const report = toParsedReport({
      bareme: 20,
      matieres: [
        { nom: 'Anglais', note: null },
        { nom: 'Physique', note: 25 },
      ],
    })
    expect(report.rows[0]?.alerts.map((a) => a.level)).toEqual(['check'])
    expect(report.rows[0]?.alerts[0]?.message).toMatch(/illisible/i)
    expect(report.rows[1]?.alerts[0]?.message).toMatch(/supérieure au barème/i)
  })

  it('ignore les valeurs hors format et borne la taille', () => {
    const report = toParsedReport({
      eleve: 'x'.repeat(200),
      periode: 'mars',
      bareme: -3,
      moyenne: { valeur: 'quinze', bareme: 20 },
      matieres: [
        { nom: '', note: 10 },
        { nom: 'Histoire', note: 'douze', coefficient: Number.POSITIVE_INFINITY },
        ...Array.from({ length: 80 }, (_, i) => ({ nom: `Matière ${i}`, note: 10 })),
      ],
    })
    expect(report.studentName).toHaveLength(40)
    expect(report.period).toBeNull()
    expect(report.scale).toBeNull()
    expect(report.printedAverage).toBeNull()
    expect(report.rows.length).toBeLessThanOrEqual(40)
    expect(report.rows[0]).toMatchObject({ name: 'Histoire', grade: null, coefficient: null })
  })

  it.each([null, undefined, 'texte', 42, [], {}])('ne plante pas sur %j', (raw) => {
    expect(toParsedReport(raw).rows).toEqual([])
  })
})
