import { toParsedReport } from '../cloud-format'
import { OcrError } from '../types'
import type { OcrProvider } from '../types'

const ENDPOINT = '/api/lire'

let availability: Promise<boolean> | null = null

/** La lecture par IA n'existe que si le serveur a une clé : sinon le bouton reste caché. */
export function cloudAvailable(): Promise<boolean> {
  availability ??= fetch(ENDPOINT, { headers: { accept: 'application/json' } })
    .then((response) => (response.ok ? response.json() : null))
    .then((body: unknown) => !!body && (body as { disponible?: unknown }).disponible === true)
    .catch(() => false)
  return availability
}

/** Envoie la photo redressée au serveur de l'application, qui la fait lire par une IA. */
export const cloudProvider: OcrProvider = {
  id: 'cloud',
  label: 'Lecture par IA',
  runsLocally: false,
  async recognize({ original, onProgress, signal }) {
    onProgress({ stage: 'recognize', ratio: 0 })
    let response: Response
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': original.type || 'image/jpeg' },
        body: original,
        ...(signal ? { signal } : {}),
      })
    } catch (error) {
      if (signal?.aborted) throw new OcrError('cancelled', 'Lecture annulée.', { cause: error })
      throw new OcrError('network', 'Pas de connexion : la lecture par IA a besoin d’internet.', { cause: error })
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: unknown } | null
      const message = typeof body?.message === 'string' ? body.message : 'La lecture par IA a échoué.'
      throw new OcrError('engine', message)
    }
    const report = toParsedReport(await response.json().catch(() => null))
    onProgress({ stage: 'recognize', ratio: 1 })
    return { kind: 'table', report }
  },
}
