import { parseDocument } from './parser'
import { preprocess } from './preprocess'
import { activeProvider } from './registry'
import { OcrError } from './types'
import type { OcrLanguage, OcrProgress, ParsedReport } from './types'

export interface ScanOptions {
  rotation: 0 | 90 | 180 | 270
  languages: OcrLanguage[]
  defaultScale: number
  onProgress(progress: OcrProgress): void
  signal?: AbortSignal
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

  const output = await activeProvider().recognize({
    ...images,
    languages,
    onProgress,
    ...(signal ? { signal } : {}),
  })
  assertActive()

  onProgress({ stage: 'parse', ratio: 0 })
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
