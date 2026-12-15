import { cloudProvider } from './providers/cloud'
import { tesseractProvider } from './providers/tesseract'
import type { OcrProvider } from './types'

/** Moteurs disponibles ; le premier est utilisé. */
export const providers: readonly [OcrProvider, ...OcrProvider[]] = [tesseractProvider]

export function activeProvider(): OcrProvider {
  return providers[0]
}

/** Moteur demandé : la lecture locale par défaut, la lecture par IA seulement sur demande de l'élève. */
export function providerFor(engine: 'local' | 'cloud'): OcrProvider {
  return engine === 'cloud' ? cloudProvider : activeProvider()
}
