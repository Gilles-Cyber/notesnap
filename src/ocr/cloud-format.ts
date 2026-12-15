import type { PeriodId, RowAlert } from '@/domain/types'
import type { ParsedReport, ParsedRow } from './types'

const PERIOD_IDS: ReadonlySet<string> = new Set<PeriodId>([
  'seq1', 'seq2', 'seq3', 'seq4', 'seq5', 'seq6', 'trim1', 'trim2', 'trim3', 'year',
])

const number = (value: unknown, max = 1000): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null
const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

/**
 * Réponse de `/api/lire` → tableau de l'application.
 * Le serveur borne déjà tout, mais la réponse vient du réseau : on revalide ici, et on signale
 * à l'élève ce qui est douteux (note illisible, note au-dessus du barème) comme pour la lecture locale.
 */
export function toParsedReport(raw: unknown): ParsedReport {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const commonScale = number(data.bareme)
  const items = Array.isArray(data.matieres) ? data.matieres.slice(0, 40) : []

  const rows: ParsedRow[] = items.flatMap((item): ParsedRow[] => {
    const entry = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const name = text(entry.nom, 60)
    if (!name) return []
    const grade = number(entry.note)
    const scale = number(entry.bareme) ?? commonScale
    const alerts: RowAlert[] = []
    if (grade === null) {
      alerts.push({ field: 'grade', level: 'check', message: 'Note illisible : saisis-la d’après la photo' })
    } else if (scale !== null && scale > 0 && grade > scale) {
      alerts.push({ field: 'grade', level: 'check', message: 'Note supérieure au barème : compare avec la photo' })
    }
    return [
      {
        name,
        grade,
        scale,
        coefficient: number(entry.coefficient, 50),
        total: null,
        rawText: text(entry.lu, 120),
        // L'IA ne donne pas de niveau de confiance : 0 veut dire « non fourni » (jamais affiché).
        confidence: 0,
        verified: false,
        alerts,
      },
    ]
  })

  const printed = data.moyenne as Record<string, unknown> | null | undefined
  const printedValue = number(printed?.valeur)
  const printedScale = number(printed?.bareme)
  const period = typeof data.periode === 'string' && PERIOD_IDS.has(data.periode) ? (data.periode as PeriodId) : null
  const studentName = text(data.eleve, 40)

  return {
    rows,
    printedAverage:
      printedValue !== null && printedScale ? { value: printedValue, scale: printedScale } : null,
    period,
    scale: commonScale,
    hasHeader: true,
    studentName: studentName || null,
  }
}
