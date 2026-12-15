import { parseDocument } from './parser'
import { preprocess } from './preprocess'
import { activeProvider, providerFor } from './registry'
import { OcrError } from './types'
import type { OcrLanguage, OcrProgress, ParsedReport } from './types'

export interface ScanOptions {
  rotation: 0 | 90 | 180 | 270
  languages: OcrLanguage[]
  defaultScale: number
  /** `cloud` envoie la photo à une IA via le serveur ; `local` (défaut) ne la fait jamais quitter l'appareil. */
  engine?: 'local' | 'cloud'
  onProgress(progress: OcrProgress): void
  signal?: AbortSignal
}

/** Prépare le moteur de lecture à l'avance (télécharge et démarre), sans bloquer l'écran. */
export function warmUpEngine(languages: OcrLanguage[]): void {
  try {
    activeProvider().warmUp?.(languages)
  } catch {
    // Simple accélération : la lecture réessaiera elle-même.
  }
}

/** De la photo au tableau : nettoyage, lecture, puis interprétation. */
export async function scanImage(
  file: Blob,
  options: ScanOptions,
): Promise<{ report: ParsedReport; photo: Blob }> {
  const { signal, defaultScale, languages } = options
  const onProgress = (progress: OcrProgress) => options.onProgress(progress)
  const assertActive = () => {
    if (signal?.aborted) throw new OcrError('cancelled', 'Lecture annulée.')
  }

  assertActive()
  onProgress({ stage: 'prepare', ratio: 0 })
  const images = await preprocess(file, options.rotation)
  assertActive()
  onProgress({ stage: 'prepare', ratio: 1 })

  const output = await providerFor(options.engine ?? 'local').recognize({
    ...images,
    languages,
    onProgress,
    ...(signal ? { signal } : {}),
  })
  assertActive()

  onProgress({ stage: 'parse', ratio: 0 })
  if (output.kind === 'words' && isDebug()) {
    // Diagnostic : texte brut de chaque ligne avec confiance, activé par localStorage['notesnap:debug'].
    const dump = output.document.lines
      .map((l) => l.words.map((w) => `${w.text}(${Math.round(w.confidence)})`).join(' '))
      .join('\n')
    console.info(`[ocr] confiance ${Math.round(output.document.confidence)}\n${dump}`)
  }
  const report =
    output.kind === 'table' ? output.report : parseDocument(output.document, defaultScale)
  if (report.rows.length === 0) {
    throw new OcrError(
      'no-table',
      'Aucune note trouvée sur cette photo. Cadre le tableau de près, bien à plat et bien éclairé.',
    )
  }
  onProgress({ stage: 'parse', ratio: 1 })
  return { report, photo: images.original }
}

function isDebug(): boolean {
  try {
    return localStorage.getItem('notesnap:debug') === '1'
  } catch {
    return false
  }
}
