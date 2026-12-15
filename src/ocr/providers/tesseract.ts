import type { PSM, Page, Worker } from 'tesseract.js'
import { parseDocument } from '../parser'
import { OcrError } from '../types'
import type { OcrDocument, OcrLanguage, OcrLine, OcrOutput, OcrProgress, OcrProvider, OcrRequest } from '../types'

/** LSTM seul : le moteur historique n'est pas embarqué. */
const OEM_LSTM = 1
/** Un bloc de texte uniforme : garde les rangées du tableau entières. */
const PSM_SINGLE_BLOCK = '6' as unknown as PSM
/** Colonne unique de texte de taille variable : autre découpage, utile quand le bloc unique échoue. */
const PSM_COLUMN = '4' as unknown as PSM

function toDocument(page: Page): OcrDocument {
  const lines = (page.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) =>
      paragraph.lines.map<OcrLine>((line) => ({
        bbox: line.bbox,
        words: line.words.map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
      })),
    ),
  )
  return { text: page.text, confidence: page.confidence, lines }
}

/**
 * Note d'une lecture : une ligne recoupée (note × coefficient = total) vaut 3, une ligne avec
 * une note 1. Mesure ce qui compte vraiment (des lignes exploitables), pas la confiance du moteur.
 */
function score(document: OcrDocument): { points: number; rows: number; verified: number } {
  const rows = parseDocument(document).rows
  const verified = rows.filter((row) => row.verified).length
  const graded = rows.filter((row) => row.grade !== null).length
  return { points: verified * 3 + graded, rows: rows.length, verified }
}

function toProgress(status: string, ratio: number): OcrProgress | null {
  if (status.includes('recognizing')) return { stage: 'recognize', ratio }
  if (status.includes('initializ')) return { stage: 'init', ratio }
  if (status.includes('loading')) return { stage: 'download', ratio }
  return null
}

function toOcrError(error: unknown, ready: boolean): OcrError {
  if (error instanceof OcrError) return error
  const detail = error instanceof Error ? error.message : String(error)
  if (!ready && (!navigator.onLine || /network|fetch|load|import|404/i.test(detail))) {
    return new OcrError(
      'network',
      'Le module de lecture n’a pas pu être téléchargé. Vérifie ta connexion puis réessaie.',
      { cause: error },
    )
  }
  return new OcrError('engine', 'La lecture a échoué. Réessaie, ou saisis tes notes à la main.', {
    cause: error,
  })
}

/** Ce que le moteur en cours doit savoir de la lecture qui l'utilise (change à chaque bulletin). */
interface Session {
  onProgress(progress: OcrProgress): void
  fail(error: unknown): void
}

interface Warm {
  key: string
  worker: Promise<Worker>
  session: Session
  /** Une lecture est en cours : le moteur ne doit ni être remis au repos ni coupé. */
  busy: boolean
  idle?: ReturnType<typeof setTimeout>
}

/** Le moteur reste prêt entre deux bulletins : la deuxième lecture démarre sans rechargement. */
const IDLE_MS = 90_000
let warm: Warm | null = null

function dropWarm(entry: Warm | null = warm) {
  if (!entry) return
  clearTimeout(entry.idle)
  if (warm === entry) warm = null
  // Vaut aussi pour un worker dont le démarrage s'achève après l'abandon.
  void entry.worker.then((worker) => worker.terminate()).catch(() => undefined)
}

function parkWarm(entry: Warm) {
  clearTimeout(entry.idle)
  entry.session = { onProgress: () => undefined, fail: () => undefined }
  entry.idle = setTimeout(() => dropWarm(entry), IDLE_MS)
}

async function startWorker(languages: OcrLanguage[], entry: () => Warm | undefined): Promise<Worker> {
  const module = await import('tesseract.js')
  // Selon l'empaquetage, le module CommonJS est exposé directement ou sous `default`.
  const createWorker = module.createWorker ?? module.default.createWorker
  return createWorker(languages, OEM_LSTM, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr/lang',
    workerBlobURL: false,
    gzip: true,
    logger: ({ status, progress }) => {
      const mapped = toProgress(status, progress)
      if (mapped) entry()?.session.onProgress(mapped)
    },
    // Un script introuvable ne rejette pas toujours la promesse : on écoute aussi ce canal.
    errorHandler: (error) => entry()?.session.fail(error),
  })
}

/** Reprend le moteur prêt s'il correspond aux langues demandées, sinon en démarre un. */
function acquire(languages: OcrLanguage[]): Warm {
  const key = [...languages].sort().join('+')
  if (warm?.key === key) {
    clearTimeout(warm.idle)
    return warm
  }
  dropWarm()
  const entry: Warm = {
    key,
    busy: false,
    session: { onProgress: () => undefined, fail: () => undefined },
    // Remplacé aussitôt : le démarrage a besoin de `entry` pour lui transmettre la progression.
    worker: new Promise<Worker>(() => undefined),
  }
  entry.worker = startWorker(languages, () => entry)
  // Si le démarrage échoue, on n'en garde pas la trace : la prochaine lecture réessaie.
  entry.worker.catch(() => {
    if (warm === entry) warm = null
  })
  warm = entry
  return entry
}

async function read(worker: Worker, image: Blob): Promise<OcrDocument> {
  const { data } = await worker.recognize(image, {}, { text: true, blocks: true })
  return toDocument(data)
}

async function recognize(request: OcrRequest): Promise<OcrOutput> {
  const { signal } = request
  const cancelled = () => new OcrError('cancelled', 'Lecture annulée.')
  if (signal?.aborted) throw cancelled()

  let interrupt: (reason: unknown) => void = () => undefined
  const interrupted = new Promise<never>((_, reject) => {
    interrupt = reject
  })
  const onAbort = () => interrupt(cancelled())
  signal?.addEventListener('abort', onAbort, { once: true })

  const entry = acquire(request.languages)
  entry.busy = true
  entry.session = {
    onProgress: (progress) => {
      if (!signal?.aborted) request.onProgress(progress)
    },
    fail: (error) => interrupt(error),
  }
  let ready = false
  const work = async (): Promise<OcrDocument> => {
    const worker = await entry.worker
    ready = true
    // Plusieurs lectures du même tableau, on garde la plus exploitable : chaque variante de
    // l'image et de la segmentation se trompe à des endroits différents.
    const passes: [Blob, PSM][] = [
      [request.image, PSM_SINGLE_BLOCK],
      [request.binarized, PSM_SINGLE_BLOCK],
      [request.image, PSM_COLUMN],
    ]
    let best: { document: OcrDocument; points: number } | null = null
    for (const [image, mode] of passes) {
      if (signal?.aborted) throw cancelled()
      await worker.setParameters({ tessedit_pageseg_mode: mode })
      const document = await read(worker, image)
      const { points, rows, verified } = score(document)
      if (!best || points > best.points) best = { document, points }
      // Tout est recoupé : inutile de relire.
      if (rows >= 2 && verified === rows) break
    }
    return best!.document
  }

  try {
    const document = await Promise.race([work(), interrupted])
    entry.busy = false
    parkWarm(entry)
    return { kind: 'words', document }
  } catch (error) {
    // Une lecture interrompue ou en échec laisse le moteur dans un état incertain : on repart à neuf.
    dropWarm(entry)
    throw toOcrError(error, ready)
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
}

/** Télécharge et démarre le moteur pendant que l'élève cadre sa photo. */
function warmUp(languages: OcrLanguage[]) {
  const entry = acquire(languages)
  if (!entry.busy) parkWarm(entry)
}

export const tesseractProvider: OcrProvider = {
  id: 'tesseract',
  label: 'Tesseract (sur l’appareil)',
  runsLocally: true,
  recognize,
  warmUp,
}
