import { describe, expect, it } from 'vitest'
import { documentFromText, parseDocument } from '../parser'

const parse = (text: string, scale?: number) => parseDocument(documentFromText(text), scale)
const HEADER = 'Matière | Note/20 | Coef | Note x Coef | Appréciation\n'
const only = (line: string) => {
  const [row] = parse(HEADER + line).rows
  if (!row) throw new Error('aucune ligne')
  return row
}
const pairs = (text: string) => parse(text).rows.map((r) => [r.grade, r.coefficient])

describe('parseDocument', () => {
  it('lit le bulletin complet et recoupe chaque ligne', () => {
    const report = parse(`BULLETIN EXEMPLE (fictif)
1er trimestre
${HEADER}Mathématiques | 16,5 | 4 | 66 | Très bien
Physique | 15 | 3 | 45 | Bien
SVT | 17 | 2 | 34 | Très bien
Français | 14,5 | 4 | 58 | Bien
Anglais | 17 | 2 | 34 | Très bien
TOTAL | | 15 | 237
Moyenne générale : 15,80/20
Moyenne de la classe : 11,20/20`)
    expect(report.rows.map((r) => [r.name, r.grade, r.coefficient])).toEqual([
      ['Mathématiques', 16.5, 4],
      ['Physique', 15, 3],
      ['SVT', 17, 2],
      ['Français', 14.5, 4],
      ['Anglais', 17, 2],
    ])
    expect(report.rows.every((r) => r.verified && r.alerts.length === 0)).toBe(true)
    expect(report).toMatchObject({
      printedAverage: { value: 15.8, scale: 20 },
      period: 'trim1',
      scale: 20,
      hasHeader: true,
    })
  })

  it('retient la colonne Moy et ignore le rang', () => {
    const { rows } = parse(`Discipline | Seq1 | Seq2 | Moy | Coef | Total | Rang
Chimie | 12 | 14 | 13 | 2 | 26 | 5e`)
    expect(rows[0]).toMatchObject({ name: 'Chimie', grade: 13, coefficient: 2, verified: true })
  })

  it('fait la moyenne de plusieurs notes sans colonne Moy', () => {
    const { rows } = parse('Matière | Seq1 | Seq2 | Coef\nChimie | 12 | 15 | 2')
    expect(rows[0]).toMatchObject({ grade: 13.5, coefficient: 2 })
    expect(rows[0]?.alerts[0]).toMatchObject({ field: 'grade', level: 'check' })
  })

  it('lit un tableau sans en-tête, dans les deux ordres', () => {
    const expected = [[12.5, 4], [14, 2]]
    expect(pairs('Maths 12,5 4 50\nAnglais 14 2 28')).toEqual(expected)
    expect(pairs('Maths 4 12,5 50\nAnglais 2 14 28')).toEqual(expected)
  })

  it('corrige les confusions de caractères et les nombres coupés', () => {
    expect(only('Anglais | l6,S | 2 | 33')).toMatchObject({ grade: 16.5, verified: true })
    expect(only('Anglais | 12, 5 | 2 | 25')).toMatchObject({ grade: 12.5, verified: true })
    expect(only('Anglais | 1O.5 | 2 | 21')).toMatchObject({ grade: 10.5, verified: true })
  })

  it('lit le barème écrit avec la note', () => {
    expect(parse('Anglais 7/10 2').rows[0]).toMatchObject({ grade: 7, scale: 10, coefficient: 2 })
  })

  it.each(['155', '1550'])('restaure la virgule perdue de %s', (text) => {
    const row = only(`Anglais | ${text} | 2 | 31`)
    expect(row.grade).toBe(15.5)
    expect(row.alerts).toContainEqual(expect.objectContaining({ field: 'grade', level: 'check' }))
  })

  it('propose la note qui colle au total', () => {
    const row = only('Mathématiques | 10,5 | 4 | 66')
    expect(row).toMatchObject({ grade: 10.5, verified: false })
    expect(row.alerts[0]).toMatchObject({ field: 'grade', level: 'check', suggestion: '16,5' })
  })

  it('déduit la note ou le coefficient manquant', () => {
    const { rows } = parse(`Matière        Note/20   Coef   Total
Anglais                    2      34
Chimie         15                 45`)
    expect(rows[0]).toMatchObject({ grade: 17, coefficient: 2 })
    expect(rows[1]).toMatchObject({ grade: 15, coefficient: 3 })
    expect(rows.every((r) => r.alerts.some((a) => a.level === 'check'))).toBe(true)
  })

  it('signale un mot peu fiable non recoupé', () => {
    const doc = documentFromText('Matière | Note/20 | Coef\nAnglais | 14 | 2')
    const word = doc.lines[1]?.words.find((w) => w.text === '14')
    if (word) word.confidence = 40
    const alerts = parseDocument(doc).rows[0]?.alerts
    expect(alerts).toContainEqual(expect.objectContaining({ field: 'grade', level: 'check' }))
  })

  it('garde une matière connue sans note', () => {
    expect(only('EPS | Abs | 2 | -')).toMatchObject({ name: 'EPS', grade: null, coefficient: 2 })
    expect(only('Histoire - Géographie | - | 2 | -')).toMatchObject({
      name: 'Histoire-Géographie',
      grade: null,
    })
  })

  it('ignore les lignes hors matières et s’arrête à la moyenne', () => {
    const { rows } = parse(`Nom : KAMGA 12 3
Classe : 3e Effectif 45
${HEADER}Groupe 1
Anglais | 14 | 2 | 28
Total groupe 1 | | 2 | 28
Moyenne trimestrielle 14
Retenues | 12 | 3 | 36`)
    expect(rows.map((r) => r.name)).toEqual(['Anglais'])
  })

  it('corrige un nom approché et conserve un nom inconnu', () => {
    const row = only('Mathemaliques | 12 | 4 | 48')
    expect(row.name).toBe('Mathématiques')
    expect(row.alerts).toEqual([expect.objectContaining({ field: 'name', level: 'info' })])
    expect(only('COUTURE FLOUE | 12 | 4 | 48').name).toBe('Couture floue')
  })

  it('ne confond pas la moyenne de l’élève et celle de la classe', () => {
    const text =
      'Anglais 14 2\nMoyenne de la classe : 11,2 Moyenne du premier : 18 Moyenne générale : 14,25'
    expect(parse(text).printedAverage).toEqual({ value: 14.25, scale: 20 })
    expect(parse('Anglais 14 2\nMoyenne classe 11,2').printedAverage).toBeNull()
  })

  it.each([
    ['Bulletin du 2ème trimestre', 'trim2'],
    ['Séquence 3', 'seq3'],
    ['First term report', 'trim1'],
    ['5e séquence', 'seq5'],
    ['Année scolaire 2025/2026', null],
  ])('reconnaît la période « %s »', (text, period) => {
    expect(parse(text).period).toBe(period)
  })

  it('fusionne les morceaux d’une même rangée', () => {
    const doc = documentFromText('Anglais\n               14    2')
    const second = doc.lines[1]
    for (const box of second ? [second.bbox, ...second.words.map((w) => w.bbox)] : []) {
      box.y0 = 3
      box.y1 = 22
    }
    expect(parseDocument(doc).rows[0]).toMatchObject({ name: 'Anglais', grade: 14, coefficient: 2 })
  })

  it('lit un bulletin anglophone', () => {
    const { rows } = parse('Subject | Mark/20 | Coef | Total | Remarks\nMathematics | 13 | 5 | 65 | Good')
    expect(rows[0]).toMatchObject({ name: 'Mathematics', grade: 13, coefficient: 5, verified: true })
  })

  it('retrouve une note dont la virgule et un chiffre sont perdus grâce au total imprimé', () => {
    const report = parse('Matière | Note/20 | Coef | Note x Coef\nFrançais | 445 | 4 | 58')
    const row = report.rows[0]!
    expect(row.grade).toBe(14.5)
    expect(row.verified).toBe(true)
    expect(row.alerts.some((a) => a.field === 'grade' && a.level === 'check')).toBe(true)
  })
})

describe('nom de l’élève', () => {
  const table = 'Matière Note Coef Total\nMathématiques 14 4 56\nAnglais 12 2 24'
  const nameOf = (header: string) => parseDocument(documentFromText(`${header}\n${table}`)).studentName

  it('lit le nom après « Élève : » et s’arrête avant « Classe »', () => {
    expect(nameOf('Élève : Élève Exemple     Classe : Exemple')).toBe('Élève Exemple')
  })
  it('lit « Nom et prénoms » et rassemble nom et prénom', () => {
    expect(nameOf('Nom et prénoms : NGONO Marie Claire')).toBe('Ngono Marie Claire')
    expect(nameOf('Nom : Dupont   Prénom : Jean   Matricule : 12345')).toBe('Dupont Jean')
  })
  it('ne prend rien quand il n’y a pas de nom, et ignore les chiffres', () => {
    expect(nameOf('Bulletin de notes')).toBeNull()
    expect(nameOf('Matricule : 12345')).toBeNull()
    expect(nameOf('Élève : 4567')).toBeNull()
  })
  it('ne cherche pas le nom dans le tableau', () => {
    const doc = documentFromText('Matière Note Coef Total\nMathématiques 14 4 56\nNom : Intrus')
    expect(parseDocument(doc).studentName).toBeNull()
  })
})
