/**
 * Transforme des mots positionnés en lignes de bulletin.
 * Fonctions pures : aucune dépendance au navigateur ni au moteur OCR.
 */
import type { BBox, PeriodId, PrintedAverage, RowAlert, RowField } from '@/domain/types'
import { deburr, editDistance } from '@/domain/text'
import type { OcrDocument, OcrLine, OcrWord, ParsedReport, ParsedRow } from './types'

const LOW_CONFIDENCE = 70

/** Nom affiché, puis variantes (sans accents ni ponctuation). */
const SUBJECTS: readonly (readonly [name: string, ...aliases: string[]])[] = [
  ['Mathématiques', 'maths', 'math', 'mathematique'],
  ['Mathematics'],
  ['Further Mathematics', 'further maths'],
  ['Additional Mathematics', 'additional maths'],
  ['Français', 'langue francaise'],
  ['French'],
  ['Anglais', 'langue anglaise'],
  ['English', 'english language'],
  ['Physique', 'sciences physiques'],
  ['Physics'],
  ['Chimie'],
  ['Chemistry'],
  ['Physique-Chimie'],
  ['PCT', 'physique chimie technologie', 'physique chimie et technologie'],
  ['SVT', 'sciences de la vie et de la terre', 'svteehb'],
  ['Sciences'],
  ['Biologie'],
  ['Biology', 'human biology'],
  ['Geology'],
  ['Histoire'],
  ['History'],
  ['Géographie'],
  ['Geography'],
  ['Histoire-Géographie', 'histoire geo', 'hist geo'],
  ['ECM', 'education a la citoyennete', 'education a la citoyennete et a la morale', 'education civique et morale'],
  ['Éducation civique'],
  ['Citizenship', 'citizenship education'],
  ['Philosophie', 'philo'],
  ['Philosophy'],
  ['Logic'],
  ['Logique'],
  ['Informatique', 'info', 'tic'],
  ['Computer Science', 'computer studies'],
  ['ICT'],
  ['EPS', 'education physique et sportive', 'education physique', 'sport'],
  ['Physical Education', 'sports'],
  ['Espagnol'],
  ['Spanish'],
  ['Allemand'],
  ['German'],
  ['Italien'],
  ['Arabe'],
  ['Chinois'],
  ['Latin'],
  ['Grec'],
  ['Littérature', 'litterature francaise'],
  ['Literature', 'literature in english', 'english literature'],
  ['Langue', 'langues'],
  ['Orthographe'],
  ['Dictée'],
  ['Grammaire'],
  ['Rédaction'],
  ['Expression écrite'],
  ['Expression orale'],
  ['Étude de texte'],
  ['Lecture'],
  ['Langues nationales', 'langue nationale', 'langues et cultures nationales'],
  ['Cultures nationales', 'culture nationale'],
  ['National Languages', 'national language'],
  ['Travail manuel', 'tm'],
  ['Manual Labour', 'manual labor'],
  ['Économie', 'sciences economiques'],
  ['Economics'],
  ['Économie générale'],
  ['Sciences économiques et sociales', 'ses'],
  ['Comptabilité', 'compta'],
  ['Accounting', 'accounts'],
  ['Commerce'],
  ['Droit'],
  ['Law'],
  ['Gestion'],
  ['Statistiques', 'statistique'],
  ['Dessin', 'arts plastiques'],
  ['Dessin technique'],
  ['Éducation artistique', 'education artistique et culturelle'],
  ['Musique', 'education musicale'],
  ['Religion', 'religious studies', 'education religieuse'],
  ['Technologie'],
  ['Électricité'],
  ['Électronique'],
  ['Mécanique'],
  ['Conduite'],
  ['ESF', 'economie sociale et familiale'],
  ['Food and Nutrition'],
  ['Home Economics'],
]

const key = (text: string): string =>
  deburr(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const DICTIONARY = SUBJECTS.flatMap(([name, ...aliases]) =>
  [key(name), ...aliases].map((alias) => ({ alias, name })),
)

interface NameMatch {
  name: string
  known: boolean
  approximate: boolean
}

function matchSubject(raw: string): NameMatch {
  const cleaned = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, '').replace(/\s+/g, ' ')
  // Sans les parenthèses (enseignant) ni les lettres isolées laissées par les traits du tableau.
  const trimmed = key(cleaned.replace(/\(.*$/, '')).replace(/^(?:[a-z] )+|(?: [a-z])+$/g, '')
  for (const candidate of [key(cleaned), trimmed]) {
    const exact = DICTIONARY.find((entry) => entry.alias === candidate)
    if (exact) return { name: exact.name, known: true, approximate: false }
  }
  if (trimmed.length >= 5) {
    const tolerance = trimmed.length >= 12 ? 3 : trimmed.length >= 8 ? 2 : 1
    let best: { name: string; distance: number } | null = null
    for (const { alias, name } of DICTIONARY) {
      if (alias.length < 5 || Math.abs(alias.length - trimmed.length) > tolerance) continue
      const distance = editDistance(alias, trimmed)
      if (distance <= tolerance && (!best || distance < best.distance)) best = { name, distance }
    }
    if (best) return { name: best.name, known: true, approximate: true }
  }
  const shouting = cleaned === cleaned.toUpperCase() && cleaned.length > 4
  const base = shouting ? cleaned.toLowerCase() : cleaned
  return { name: base.charAt(0).toUpperCase() + base.slice(1), known: false, approximate: false }
}

/* ---------- Jetons ---------- */

const center = (box: BBox): number => (box.x0 + box.x1) / 2

function union(boxes: BBox[]): BBox {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  }
}

/** Découpe sur les traits de tableau lus comme des caractères. */
function splitWord(word: OcrWord): OcrWord[] {
  const step = (word.bbox.x1 - word.bbox.x0) / Math.max(1, word.text.length)
  return [...word.text.matchAll(/[^|[\]\s]+/g)].map((match) => ({
    text: match[0],
    confidence: word.confidence,
    bbox: {
      ...word.bbox,
      x0: word.bbox.x0 + match.index * step,
      x1: word.bbox.x0 + (match.index + match[0].length) * step,
    },
  }))
}

/** Recolle « 12, 5 », « 12 ,5 » et « 15 / 20 ». */
function glueNumbers(words: OcrWord[]): OcrWord[] {
  const result: OcrWord[] = []
  for (const word of words) {
    const previous = result.at(-1)
    const gap = Math.max(12, (word.bbox.y1 - word.bbox.y0) * 0.9)
    if (
      previous &&
      word.bbox.x0 - previous.bbox.x1 < gap &&
      ((/^\d+[.,]$/.test(previous.text) && /^\d{1,2}(?:\/\d+)?$/.test(word.text)) ||
        (/^\d+$/.test(previous.text) && /^[.,]\d{1,2}$/.test(word.text)) ||
        (/^\d+(?:[.,]\d+)?$/.test(previous.text) && /^\/\d*$/.test(word.text)) ||
        (/^\d+(?:[.,]\d+)?\/$/.test(previous.text) && /^\d+$/.test(word.text)))
    ) {
      result[result.length - 1] = {
        text: previous.text + word.text,
        confidence: Math.min(previous.confidence, word.confidence),
        bbox: union([previous.bbox, word.bbox]),
      }
    } else result.push(word)
  }
  return result
}

/** Regroupe les morceaux d'une même rangée, que l'OCR sépare parfois colonne par colonne. */
function mergeLines(lines: OcrLine[]): OcrWord[][] {
  const merged: { bbox: BBox; words: OcrWord[] }[] = []
  const sorted = lines
    .filter((line) => line.words.length > 0)
    .sort((a, b) => a.bbox.y0 + a.bbox.y1 - b.bbox.y0 - b.bbox.y1)
  for (const line of sorted) {
    const previous = merged.at(-1)
    if (previous) {
      const overlap =
        Math.min(previous.bbox.y1, line.bbox.y1) - Math.max(previous.bbox.y0, line.bbox.y0)
      const height = Math.min(previous.bbox.y1 - previous.bbox.y0, line.bbox.y1 - line.bbox.y0)
      // Si les mots se superposent aussi en x, ce sont deux rangées serrées, pas une seule.
      const collides = line.words.some((w) =>
        previous.words.some(
          (p) => Math.min(p.bbox.x1, w.bbox.x1) - Math.max(p.bbox.x0, w.bbox.x0) > 4,
        ),
      )
      if (overlap > height * 0.5 && !collides) {
        previous.words.push(...line.words)
        previous.bbox = union([previous.bbox, line.bbox])
        continue
      }
    }
    merged.push({ bbox: line.bbox, words: [...line.words] })
  }
  return merged
    .map(({ words }) => glueNumbers(words.flatMap(splitWord).sort((a, b) => a.bbox.x0 - b.bbox.x0)))
    .filter((words) => words.length > 0)
}

const textOf = (words: OcrWord[]): string => words.map((w) => w.text).join(' ')

/* ---------- Nombres ---------- */

interface Cell {
  word: OcrWord
  value: number | null
  scale: number | null
  decimal: boolean
  kind: 'number' | 'ordinal' | 'absent'
}

const ABSENT = /^(?:abs(?:ent|ente|ence)?|disp(?:ense)?e?|nc|nn|n[./]?[ca]\.?|[-–—_]+)\.?$/
const DASHES = /^[-–—_]+$/

/** O→0, l→1, S→5, B→8, seulement si le jeton contient déjà un chiffre et rien d'autre de suspect. */
function fixDigits(text: string): string {
  if (!/\d/.test(text) || !/^[\dOolISB.,/]+$/.test(text)) return text
  return text.replace(/[Oo]/g, '0').replace(/[lI]/g, '1').replace(/S/g, '5').replace(/B/g, '8')
}

function readCell(word: OcrWord): Cell | null {
  const empty = { word, value: null, scale: null, decimal: false }
  if (ABSENT.test(deburr(word.text))) return { ...empty, kind: 'absent' }
  if (/^\d{1,3}(?:er|ere|e|eme|nd|nde|st|rd|th|[°º])\.?$/.test(deburr(word.text))) {
    return { ...empty, kind: 'ordinal' }
  }
  const text = fixDigits(word.text.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ''))
  const match = /^(\d{1,5}(?:[.,]\d{1,3})?)(?:\/(\d{1,4}))?$/.exec(text)
  if (!match) return null
  const number = match[1] ?? ''
  return {
    word,
    value: Number(number.replace(',', '.')),
    scale: Number(match[2] ?? 0) || null,
    decimal: /[.,]/.test(number),
    kind: 'number',
  }
}

const round2 = (value: number): number => Math.round(value * 100) / 100
const french = (value: number): string => String(round2(value)).replace('.', ',')

/* ---------- En-tête ---------- */

type ColumnKind =
  | 'subject'
  | 'mark'
  | 'average'
  | 'coefficient'
  | 'total'
  | 'scale'
  | 'rank'
  | 'remark'
  | 'other'

interface Column {
  kind: ColumnKind
  x0: number
  x1: number
}

/** Du plus précis au plus général : chaque motif consomme le texte reconnu. */
const COLUMN_PATTERNS: readonly (readonly [ColumnKind, RegExp])[] = [
  [
    'other',
    /\b(?:moy\w*\.?|average|avg)\s*(?:de\s*)?(?:la\s*)?(?:cl\b|class\w*|gen\w*)\.?|\bclass\s+(?:average|avg)\b|\bmin\b|\bmax\b/g,
  ],
  [
    'total',
    /\b(?:notes?|moy\w*\.?|marks?|n|m)\s*(?:\/\s*\d+\s*)?[x×*]\s*(?:coe\w*\.?|cf\b|c\b)|\btota(?:l|ux)\b|\bpoints?\b|\bpts\b|\bproduits?\b|\bnxc\b/g,
  ],
  ['subject', /\bmat[il]eres?\b|\bdisciplines?\b|\bsubjects?\b/g],
  ['coefficient', /\bcoe\w*\.?|\bcft?\b|\bweight\b/g],
  ['scale', /\bbareme\b|\bout of\b/g],
  ['rank', /\brang\b|\brank\b|\brg\b|\bposition\b/g],
  [
    'remark',
    /\bapprec\w*\.?|\bobserv\w*\.?|\bremarks?\b|\bmentions?\b|\bvisa\b|\benseignants?\b|\bprofesseurs?\b|\bteachers?\b|\bsignatures?\b|\bcotes?\b/g,
  ],
  ['average', /\bmoy\w*\.?|\baverage\b|\bavg\b/g],
  [
    'mark',
    /\bnotes?\b|\bmarks?\b|\bscores?\b|\bgrades?\b|\bseq\w*\.?\s*\d?|\beval\w*\.?\s*\d?|\bdevoirs?\s*\d?|\bcompo\w*\.?|\btests?\s*\d?/g,
  ],
]

function readHeader(words: OcrWord[]): Column[] {
  let text = ''
  const starts: { at: number; length: number; bbox: BBox }[] = []
  for (const word of words) {
    const plain = deburr(word.text)
    starts.push({ at: text.length, length: Math.max(1, plain.length), bbox: word.bbox })
    text += `${plain} `
  }
  const xAt = (index: number): number => {
    const entry = starts.filter((s) => s.at <= index).at(-1)
    if (!entry) return 0
    const { x0, x1 } = entry.bbox
    return x0 + ((x1 - x0) * Math.min(entry.length, index - entry.at)) / entry.length
  }
  const columns: Column[] = []
  for (const [kind, pattern] of COLUMN_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const end = match.index + match[0].trimEnd().length
      columns.push({ kind, x0: xAt(match.index), x1: xAt(end) })
    }
    text = text.replace(pattern, (found) => '#'.repeat(found.length))
  }
  return columns.sort((a, b) => a.x0 - b.x0)
}

function isHeader(columns: Column[], words: OcrWord[]): boolean {
  // Une rangée de données contient une décimale, jamais un en-tête.
  if (words.some((word) => /^\d+[.,]\d/.test(word.text))) return false
  const has = (kind: ColumnKind) => columns.some((c) => c.kind === kind)
  const values = has('mark') || has('average')
  if (has('subject')) return values || has('coefficient') || has('total')
  return values && has('coefficient')
}

function headerScale(words: OcrWord[]): number | null {
  const match = /(?:\/|\bsur|\bout of)\s*(\d{1,3})(?!\d)/.exec(deburr(textOf(words)))
  const scale = Number(match?.[1] ?? 0)
  return scale >= 5 ? scale : null
}

/* ---------- Lignes hors tableau ---------- */

const IGNORED =
  /^(?:tota(?:l|ux)|sous total|moyennes?|moy|average|term average|class|overall|rang|rank|position|effectifs?|enrol\w*|noms?|names?|prenoms?|matricule|eleve|student|classe|annee|year|academic|groupe|group|bulletin|report|republi\w*|ministere|ministry|lycee|college|etablissement|school|date|nee?|sexe|age|premier|dernier|highest|lowest|mentions?|decision|appreciations?|observations?|signature|visa|absences?|retards?|redoublant|tableau d|trimestre|sequence|term|page|tel|bp|b p|le proviseur|le principal|parents?|\d+ ?(?:er|e|eme|re|ere|st|nd|rd|th) (?:trim|seq|term)\w*)(?![a-z])/

/** Corrige les mots-clés de bas de tableau mal lus (« Moyerne », « T0TAL »). */
function labelKey(words: OcrWord[]): string {
  return key(textOf(words))
    .split(' ')
    .map((word) => {
      const letters = word.replace(/0/g, 'o').replace(/1/g, 'l')
      if (letters === 'total') return 'total'
      if (letters.length < 6) return word
      const keywords = ['moyenne', 'generale', 'trimestrielle']
      return keywords.find((keyword) => editDistance(keyword, letters) <= 1) ?? word
    })
    .join(' ')
}

const END_OF_TABLE =
  /\bmoyenne (?:generale|trimestrielle|sequentielle|annuelle|du trimestre|de l eleve)|\b(?:general|overall|term|final|annual) average\b/

interface ScoredAverage extends PrintedAverage {
  score: number
}

function readAverage(words: OcrWord[], fallbackScale: number): ScoredAverage | null {
  const text = deburr(words.map((w) => fixDigits(w.text)).join(' '))
    .replace(/\bmoye\w{2,3}\b/g, 'moyenne')
    .replace(/\b\d\s?(?:er|ere|e|eme|st|nd|rd|th)\b/g, ' ')
    .replace(/\b(trimestre|sequence|term)\s*\d\b/g, '$1')
    .replace(/(?:\/|\bsur)\s*\d+\s*\)?\s*[:=]/g, ':')
  const pattern =
    /\b(?:moyenne|moy|average)\b([^\d]*)(\d+(?:[.,]\d+)?)(?:\s*(?:\/|sur)\s*(\d+))?/g
  let best: ScoredAverage | null = null
  for (const match of text.matchAll(pattern)) {
    const before = text.slice(Math.max(0, match.index - 10), match.index)
    const label = `${before} ${match[1] ?? ''}`
    if (/class|premier|dernier|first|last|highest|lowest|\bmin|\bmax|\bplus\b/.test(label)) continue
    const scale = Number(match[3] ?? 0) || fallbackScale
    const raw = match[2] ?? ''
    let value = Number(raw.replace(',', '.'))
    if (value > scale && /^\d{3,4}$/.test(raw)) value /= raw.length === 4 ? 100 : 10
    if (value > scale) continue
    const score = /general|trimestr|sequent|annuel|overall|term|eleve/.test(label) ? 2 : 1
    if (!best || score > best.score) best = { value, scale, score }
  }
  return best
}

const ORDINALS: Readonly<Record<string, number>> = {
  premier: 1, premiere: 1, first: 1, l: 1, i: 1,
  deuxieme: 2, second: 2, seconde: 2, ii: 2,
  troisieme: 3, third: 3, iii: 3,
  quatrieme: 4, fourth: 4,
  cinquieme: 5, fifth: 5,
  sixieme: 6, sixth: 6,
}
const RANK =
  '([1-6]|[li]|premiere?|first|deuxieme|seconde?|troisieme|third|quatrieme|fourth|cinquieme|fifth|sixieme|sixth)\\s?(?:ere|er|eme|e|re|nde|nd|st|rd|th)?\\s+'
const TERM = new RegExp(`\\b${RANK}(?:trim|term)|\\b(?:trimestre|term)\\s*(?:n\\W{0,2})?([1-3]|i{1,3})\\b`)
const SEQUENCE = new RegExp(`\\b${RANK}seq|\\bseq\\w*\\.?\\s*(?:n\\W{0,2})?([1-6])\\b`)
const TERMS: readonly PeriodId[] = ['trim1', 'trim2', 'trim3']
const SEQUENCES: readonly PeriodId[] = ['seq1', 'seq2', 'seq3', 'seq4', 'seq5', 'seq6']

function readPeriod(lines: OcrWord[][]): PeriodId | null {
  const texts = lines.map((words) => deburr(textOf(words)))
  const find = (pattern: RegExp, periods: readonly PeriodId[]): PeriodId | null => {
    for (const text of texts) {
      const match = pattern.exec(text)
      const rank = match?.[1] ?? match?.[2]
      const period = rank ? periods[(ORDINALS[rank] ?? Number(rank)) - 1] : undefined
      if (period) return period
    }
    return null
  }
  const annual = texts.some((t) => /bulletin (?:\w+ )?annuel|annual report|moyenne annuelle/.test(t))
  return find(TERM, TERMS) ?? find(SEQUENCE, SEQUENCES) ?? (annual ? 'year' : null)
}

/* ---------- Rangées ---------- */

interface RawRow {
  words: OcrWord[]
  nameWords: OcrWord[]
  cells: Cell[]
}

function splitRow(words: OcrWord[]): RawRow {
  const at = (index: number): string => words[index]?.text ?? ''
  let start = 0
  // Numéro de ligne devant le nom : « 1. Mathématiques ».
  while (start < words.length - 1 && /^\W*\d{0,2}\W*$/.test(at(start)) && /\p{L}{2}/u.test(at(start + 1))) start++
  const isValue = (word: OcrWord, index: number): boolean => {
    if (index < start || !readCell(word)) return false
    // « Histoire - Géographie » : le tiret fait partie du nom.
    const next = at(index + 1)
    if (DASHES.test(word.text) && /^\p{L}{2}/u.test(next) && !ABSENT.test(deburr(next))) return false
    // « Langue vivante 2 »
    return !(/^[123]$/.test(word.text) && /^(?:lv|vivante|langue)$/.test(deburr(at(index - 1))))
  }
  const found = words.findIndex(isValue)
  const end = found < 0 ? words.length : found
  return {
    words,
    nameWords: words.slice(start, end),
    cells: words.slice(end).flatMap((word) => readCell(word) ?? []),
  }
}

interface Assigned {
  marks: Cell[]
  coefficient: Cell | null
  total: Cell | null
  scale: number | null
}

function assignByHeader(cells: Cell[], columns: Column[]): Assigned {
  const numeric = columns.filter((c) => c.kind !== 'subject' && c.kind !== 'remark')
  const hasRank = numeric.some((c) => c.kind === 'rank')
  const ordered = hasRank ? cells : cells.filter((c) => c.kind !== 'ordinal')
  const pairs: { cell: Cell; kind: ColumnKind }[] = []
  if (ordered.length === numeric.length) {
    // Autant de valeurs que de colonnes : l'ordre est plus sûr que la position.
    ordered.forEach((cell, i) => pairs.push({ cell, kind: numeric[i]?.kind ?? 'other' }))
  } else {
    for (const cell of cells) {
      if (cell.kind === 'ordinal') continue
      const x = center(cell.word.bbox)
      let nearest: { kind: ColumnKind; distance: number } | null = null
      for (const { kind, x0, x1 } of columns) {
        if (kind === 'subject') continue
        const distance = Math.max(x0 - x, x - x1, 0) + Math.abs((x0 + x1) / 2 - x) * 0.1
        if (!nearest || distance < nearest.distance) nearest = { kind, distance }
      }
      if (nearest) pairs.push({ cell, kind: nearest.kind })
    }
  }
  const all = (kind: ColumnKind) =>
    pairs.filter((p) => p.kind === kind && p.cell.value !== null).map((p) => p.cell)
  const average = all('average')[0]
  return {
    marks: average ? [average] : all('mark'),
    coefficient: all('coefficient')[0] ?? null,
    total: all('total')[0] ?? null,
    scale: all('scale')[0]?.value ?? null,
  }
}

function isProduct(grade: number, coefficient: number, total: number): boolean {
  const product = grade * coefficient
  // Un total entier peut avoir été arrondi à l'unité.
  const rounded = Number.isInteger(total) && Math.abs(product - Math.round(product)) > 0.01
  return Math.abs(product - total) <= (rounded ? 0.501 : 0.06 + 0.006 * coefficient)
}

function isTriple(a: Cell | undefined, b: Cell | undefined, c: Cell | undefined): boolean {
  const [x, y, z] = [a?.value ?? null, b?.value ?? null, c?.value ?? null]
  return x !== null && y !== null && z !== null && isProduct(x, y, z)
}

const withValue = (cell: Cell | undefined): Cell | null => (cell && cell.value !== null ? cell : null)

/** Sans en-tête : « note, coef, total » ou « coef, note, total », déduit de tout le document. */
function headerlessAssigner(rows: RawRow[]): (cells: Cell[]) => Assigned {
  const numbers = (cells: Cell[]) => cells.filter((c) => c.kind !== 'ordinal')
  const firsts: Cell[] = []
  const seconds: Cell[] = []
  for (const { cells } of rows) {
    const [a, b] = numbers(cells)
    if (!a || !b || a.value === null || b.value === null || a.scale !== null) continue
    firsts.push(a)
    seconds.push(b)
  }
  const sum = (cells: Cell[]) => cells.reduce((total, c) => total + (c.value ?? 0), 0)
  const swapped =
    firsts.length > 0 &&
    firsts.every((c) => !c.decimal && (c.value ?? 0) >= 1 && (c.value ?? 0) <= 12) &&
    (seconds.some((c) => c.decimal) || sum(seconds) > sum(firsts))
  const triples = rows.map((row) => numbers(row.cells)).filter((cells) => cells.length >= 3)
  const matching = triples.filter(([a, b, c]) => isTriple(a, b, c)).length
  const hasTotal = matching > 0 && matching * 2 >= triples.length

  return (cells) => {
    const list = numbers(cells)
    // Seq1, Seq2, Moy, Coef, Total : le dernier triplet cohérent donne la moyenne.
    let offset = Math.max(0, list.length - 3)
    while (offset > 0 && !isTriple(list[offset], list[offset + 1], list[offset + 2])) offset--
    const [first, second, third] = list.slice(offset)
    const inverted = swapped && second !== undefined
    const mark = withValue(inverted ? second : first)
    return {
      marks: mark ? [mark] : [],
      coefficient: withValue(inverted ? first : second),
      total: hasTotal || offset > 0 ? withValue(third) : null,
      scale: null,
    }
  }
}

function resolveRow(
  raw: RawRow,
  assigned: Assigned,
  name: NameMatch,
  tableScale: number | null,
  defaultScale: number,
): ParsedRow {
  const alerts: RowAlert[] = []
  const check = (field: RowField, message: string, suggestion?: string) => {
    alerts.push({ field, level: 'check', message, ...(suggestion ? { suggestion } : {}) })
  }

  const scale = assigned.marks.find((m) => m.scale !== null)?.scale ?? assigned.scale ?? tableScale
  const limit = scale ?? defaultScale
  let coefficient = assigned.coefficient?.value ?? null
  let total = assigned.total?.value ?? null
  if (coefficient !== null && (coefficient <= 0 || coefficient > 100)) {
    check('coefficient', `Coefficient « ${assigned.coefficient?.word.text ?? ''} » illisible : à saisir`)
    coefficient = null
  }

  // Virgule perdue : « 155 » sur 20 ne peut être que 15,5.
  const marks = assigned.marks.map((cell) => {
    const value = cell.value ?? 0
    if (value <= limit || cell.decimal) return value
    // Un chiffre et la virgule se perdent souvent ensemble (« 14,5 » lu « 445 ») : si le total
    // imprimé ÷ coefficient donne un nombre à un caractère près, c'est lui, à faire confirmer.
    if (coefficient !== null && total !== null) {
      const byTotal = round2(total / coefficient)
      const digits = (n: number) => String(n).replace(/\D/g, '')
      if (byTotal <= limit && editDistance(digits(value), digits(byTotal)) <= 1) {
        check('grade', `« ${cell.word.text} » lu comme ${french(byTotal)} d’après le total imprimé`)
        return byTotal
      }
    }
    const options = [value / 10, value / 100].filter((v) => v <= limit)
    const proven = options.find(
      (v) => coefficient !== null && total !== null && isProduct(v, coefficient, total),
    )
    const restored = proven ?? options[0]
    if (restored === undefined) return value
    check('grade', `Virgule sans doute perdue : « ${cell.word.text} » lu comme ${french(restored)}`)
    return round2(restored)
  })
  let grade = marks.length > 0 ? round2(marks.reduce((a, b) => a + b, 0) / marks.length) : null
  if (marks.length > 1) {
    check('grade', `Moyenne de ${marks.length} notes (${marks.map(french).join(' et ')}) : vérifie`)
  }

  let verified = false
  if (total !== null && grade !== null && coefficient !== null) {
    const [g, c, t] = [grade, coefficient, total]
    const readings = assigned.total?.decimal ? [t] : [t, t / 10, t / 100]
    const fit = readings.find((v) => isProduct(g, c, v) && (v > 0 || g === 0))
    if (fit !== undefined) {
      total = round2(fit)
      verified = true
    } else {
      const message = `${french(g)} × ${french(c)} ne donne pas le total imprimé (${french(t)})`
      const byTotal = round2(t / c)
      const byGrade = g > 0 ? t / g : 0
      const plausible = byTotal <= limit && isProduct(byTotal, c, t)
      const isQuarter = Math.abs(byTotal * 4 - Math.round(byTotal * 4)) < 0.01
      const wholeCoefficient =
        byGrade >= 1 && byGrade <= 20 && Math.abs(byGrade - Math.round(byGrade)) < 0.01
      // Une note tombe presque toujours sur un quart de point ; sinon le coefficient est suspect.
      if (wholeCoefficient && !(plausible && isQuarter)) check('coefficient', message, french(byGrade))
      else check('grade', message, plausible ? french(byTotal) : undefined)
    }
  } else if (total !== null && grade === null && coefficient !== null) {
    const deduced = round2(total / coefficient)
    if (total > 0 && deduced <= limit) {
      grade = deduced
      check('grade', `Note déduite du total : ${french(total)} ÷ ${french(coefficient)}`)
    }
  } else if (total !== null && grade !== null && grade > 0) {
    const deduced = Math.round((total / grade) * 2) / 2
    if (deduced > 0 && deduced <= 20 && isProduct(grade, deduced, total)) {
      coefficient = deduced
      check('coefficient', `Coefficient déduit du total : ${french(total)} ÷ ${french(grade)}`)
    }
  }

  if (grade === null && coefficient === null && total !== null) {
    check('grade', `Note et coefficient illisibles (total lu : ${french(total)}) : à saisir d’après ta photo`)
  }

  if (grade !== null && grade > limit) check('grade', `La note dépasse le barème (${french(limit)})`)

  const isDoubtful = (words: OcrWord[]) => words.some((w) => w.confidence < LOW_CONFIDENCE)
  const markWords = assigned.marks.map((c) => c.word)
  const coefficientWords = assigned.coefficient ? [assigned.coefficient.word] : []
  if (!verified) {
    const fields: [RowField, OcrWord[]][] = [['grade', markWords], ['coefficient', coefficientWords]]
    for (const [field, words] of fields) {
      if (isDoubtful(words) && !alerts.some((a) => a.field === field)) {
        check(field, 'Lecture incertaine : compare avec la photo')
      }
    }
  }

  if (name.name === '') check('name', 'Nom de la matière illisible')
  else if (name.approximate) {
    const message = `Lu « ${textOf(raw.nameWords)} », corrigé en « ${name.name} »`
    alerts.push({ field: 'name', level: 'info', message })
  } else if (!name.known && isDoubtful(raw.nameWords)) {
    check('name', 'Nom incertain : compare avec la photo')
  }

  const used = [...raw.nameWords, ...markWords, ...coefficientWords]
  const confidence = used.reduce((sum, w) => sum + w.confidence, 0) / Math.max(1, used.length)
  return {
    name: name.name,
    grade,
    scale,
    coefficient,
    total,
    rawText: textOf(raw.words),
    confidence: Math.round(confidence),
    bbox: union(raw.words.map((w) => w.bbox)),
    verified,
    alerts,
  }
}

interface Header {
  columns: Column[]
  scale: number | null
  /** Lignes d'en-tête, y compris répétées. */
  indexes: Set<number>
  firstRow: number
}

function findHeader(lines: OcrWord[][]): Header | null {
  let header: Header | null = null
  for (const [index, words] of lines.entries()) {
    const columns = readHeader(words)
    if (!isHeader(columns, words)) continue
    if (header) {
      header.indexes.add(index)
      continue
    }
    header = { columns, scale: headerScale(words), indexes: new Set([index]), firstRow: index + 1 }
    // En-tête sur deux lignes : « /20 » ou un complément sous les titres.
    const next = lines[index + 1]
    if (!next || next.some((w) => /^\d+(?:[.,]\d+)?$/.test(w.text))) continue
    const more = readHeader(next)
    const continues = more.length > 0 || /^\W*\/\s*\d+/.test(textOf(next))
    if (!continues || matchSubject(textOf(next)).known || IGNORED.test(labelKey(next))) continue
    const added = more.filter((m) => !columns.some((c) => c.kind === m.kind))
    header.columns = [...columns, ...added].sort((a, b) => a.x0 - b.x0)
    header.scale ??= headerScale(next)
    header.indexes.add(index + 1)
  }
  return header
}

/* ---------- Nom de l'élève ---------- */

const NAME_LABEL =
  /(?:^|\s)(?:nom(?:s)?(?:\s+et\s+pr[eé]noms?)?(?:\s+de\s+l['’]?\s*[eé]l[eè]ve)?|[eé]l[eè]ve|candidat(?:e)?)\s*[:;：=]\s*/i
const NAME_STOP =
  /\s+(?:classe|matricule|n[ée]e?\s+le|sexe|date|ann[ée]e|effectif|redoublant|[aâ]ge|rang|moyenne)\b/i

/** Cherche « Nom : … » ou « Élève : … » au-dessus du tableau. Renvoie null si rien de plausible. */
function readStudentName(lines: OcrWord[][]): string | null {
  for (const words of lines) {
    const text = textOf(words)
    const label = NAME_LABEL.exec(text)
    if (!label) continue
    let rest = text.slice(label.index + label[0].length).replace(/\bpr[eé]noms?\s*[:;：=]?/gi, ' ')
    const stop = NAME_STOP.exec(rest)
    if (stop) rest = rest.slice(0, stop.index)
    const tokens = rest
      .split(/\s+/)
      .map((token) => token.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
      .filter((token) => /^\p{L}[\p{L}'’-]+$/u.test(token))
      // « KAMGA JEAN » devient « Kamga Jean » ; les autres graphies restent telles que lues.
      .map((token) => (token === token.toUpperCase() ? token[0]! + token.slice(1).toLowerCase() : token))
    const name = tokens.join(' ')
    if (tokens.length > 0 && tokens.length <= 5 && name.length <= 40) return name
  }
  return null
}

export function parseDocument(doc: OcrDocument, defaultScale = 20): ParsedReport {
  const lines = mergeLines(doc.lines)
  const header = findHeader(lines)
  const scale = header?.scale ?? null

  const candidates: { raw: RawRow; name: NameMatch }[] = []
  let average: ScoredAverage | null = null
  let ended = false
  for (const [index, words] of lines.entries()) {
    if (header?.indexes.has(index)) continue
    const label = labelKey(words)
    const found = readAverage(words, scale ?? defaultScale)
    if (found && (!average || found.score > average.score)) average = found
    if (candidates.length > 0 && END_OF_TABLE.test(label)) ended = true
    if (ended || index < (header?.firstRow ?? 0) || IGNORED.test(label)) continue

    const raw = splitRow(words)
    const name = matchSubject(textOf(raw.nameWords))
    const values = raw.cells.filter((c) => c.value !== null).length
    // Un nom abîmé par un trait du tableau ne doit pas faire disparaître la ligne : on la garde
    // « à vérifier » dès qu'elle porte un nombre et un mot lisible (ex. « Fans » pour « Anglais »).
    const hasWord = raw.nameWords.some((w) => /\p{L}{3,}/u.test(w.text))
    const plausible = header
      ? values > (name.name === '' && !hasWord ? 1 : 0)
      : name.name !== '' && values > 1 && (raw.cells[0]?.value ?? Infinity) <= defaultScale
    if (name.known || plausible) candidates.push({ raw, name })
  }

  const assign = header
    ? (cells: Cell[]) => assignByHeader(cells, header.columns)
    : headerlessAssigner(candidates.map((c) => c.raw))
  const rows = candidates.flatMap(({ raw, name }) => {
    const assigned = assign(raw.cells)
    const useful =
      assigned.marks.length > 0 ||
      assigned.total !== null ||
      (name.name !== '' && assigned.coefficient !== null)
    return name.known || useful ? [resolveRow(raw, assigned, name, scale, defaultScale)] : []
  })

  return {
    rows,
    printedAverage: average ? { value: average.value, scale: average.scale } : null,
    period: readPeriod(lines.filter((_, index) => !header?.indexes.has(index))),
    scale,
    hasHeader: header !== null,
    studentName: readStudentName(lines.slice(0, header?.firstRow ?? lines.length)),
  }
}

/** Mots positionnés sur une grille fixe (10 × 20 px par caractère) à partir d'un texte brut. */
export function documentFromText(text: string): OcrDocument {
  const lines = text.split(/\r?\n/).flatMap<OcrLine>((line, index) => {
    const y0 = index * 30
    const words = [...line.matchAll(/\S+/g)].map<OcrWord>((match) => ({
      text: match[0],
      confidence: 95,
      bbox: { x0: match.index * 10, y0, x1: (match.index + match[0].length) * 10, y1: y0 + 20 },
    }))
    return words.length > 0 ? [{ words, bbox: union(words.map((w) => w.bbox)) }] : []
  })
  return { text, confidence: 95, lines }
}
