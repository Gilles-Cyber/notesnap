import type { PSM, Page, Worker } from 'tesseract.js'
import { OcrError } from '../types'
import type { OcrDocument, OcrLine, OcrOutput, OcrProgress, OcrProvider, OcrRequest } from '../types'

/** LSTM seul : le moteur historique n'est pas embarqué. */
const OEM_LSTM = 1
/** Un bloc de texte uniforme : garde les rangées du tableau entières. */
const PSM_SINGLE_BLOCK = '6' as unknown as PSM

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

function countNumbers(document: OcrDocument): number {
  const words = document.lines.flatMap((line) => line.words)
  return words.filter((word) => /^\W*\d+(?:[.,/]\d+)*\W*$/.test(word.text)).length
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

async function startWorker(request: OcrRequest, onFailure: (error: unknown) => void): Promise<Worker> {
  const module = await import('tesseract.js')
  // Selon l'empaquetage, le module CommonJS est exposé directement ou sous `default`.
  const createWorker = module.createWorker ?? module.default.createWorker
  return createWorker(request.languages, OEM_LSTM, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr/lang',
    workerBlobURL: false,
    gzip: true,
    logger: ({ status, progress }) => {
      const mapped = toProgress(status, progress)
      if (mapped && !request.signal?.aborted) request.onProgress(mapped)
    },
    // Un script introuvable ne rejette pas toujours la promesse : on écoute aussi ce canal.
    errorHandler: onFailure,
  })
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

  let ready = false
  const starting = startWorker(request, (error) => interrupt(error))
  const work = async (): Promise<OcrDocument> => {
    const worker = await starting
    ready = true
    await worker.setParameters({ tessedit_pageseg_mode: PSM_SINGLE_BLOCK })
    const first = await read(worker, request.image)
    if (countNumbers(first) >= 2) return first
    const second = await read(worker, request.binarized)
    return countNumbers(second) > countNumbers(first) ? second : first
  }

  try {
    return { kind: 'words', document: await Promise.race([work(), interrupted]) }
  } catch (error) {
    throw toOcrError(error, ready)
  } finally {
    signal?.removeEventListener('abort', onAbort)
    // Vaut aussi pour un worker dont le démarrage s'achève après l'annulation.
    void starting.then((worker) => worker.terminate()).catch(() => undefined)
  }
}

export const tesseractProvider: OcrProvider = {
  id: 'tesseract',
  label: 'Tesseract (sur l’appareil)',
  runsLocally: true,
  recognize,
}
