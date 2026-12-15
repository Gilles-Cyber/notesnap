import { tesseractProvider } from './providers/tesseract'
import type { OcrProvider } from './types'

/** Moteurs disponibles ; le premier est utilisé. */
export const providers: readonly [OcrProvider, ...OcrProvider[]] = [tesseractProvider]

export function activeProvider(): OcrProvider {
  return providers[0]
}
