/**
 * Nettoyage de la photo avant lecture. Les fonctions pixel sont pures ;
 * seul `preprocess` touche au canvas.
 */
import { OcrError } from './types'

const TARGET_WIDTH = 1900
const MAX_PIXELS = 5_000_000
const MAX_SKEW = 8

/** Niveaux de gris (luminance) depuis des pixels RGBA. */
export function toGray(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const gray = new Uint8ClampedArray(rgba.length / 4)
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = (rgba[p]! * 299 + rgba[p + 1]! * 587 + rgba[p + 2]! * 114) / 1000
  }
  return gray
}

/** Valeur sous laquelle se trouve la part `ratio` des pixels. */
function percentile(histogram: Uint32Array, count: number, ratio: number): number {
  const wanted = count * ratio
  let seen = 0
  for (let value = 0; value < 256; value++) {
    seen += histogram[value]!
    if (seen >= wanted) return value
  }
  return 255
}

/** Divise par le fond local (85e centile de chaque bloc, interpolé) pour effacer les ombres. */
export function flattenIllumination(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  block = 64,
): Uint8ClampedArray {
  const columns = Math.ceil(width / block)
  const rows = Math.ceil(height / block)
  const background = new Float32Array(columns * rows)
  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < columns; bx++) {
      const histogram = new Uint32Array(256)
      let count = 0
      for (let y = by * block; y < Math.min(height, (by + 1) * block); y += 2) {
        for (let x = bx * block; x < Math.min(width, (bx + 1) * block); x += 2) {
          const value = gray[y * width + x]!
          histogram[value] = histogram[value]! + 1
          count++
        }
      }
      background[by * columns + bx] = Math.max(40, percentile(histogram, count, 0.85))
    }
  }
  const out = new Uint8ClampedArray(gray.length)
  for (let y = 0; y < height; y++) {
    const fy = Math.min(rows - 1, Math.max(0, y / block - 0.5))
    const y0 = Math.floor(fy)
    const y1 = Math.min(rows - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < width; x++) {
      const fx = Math.min(columns - 1, Math.max(0, x / block - 0.5))
      const x0 = Math.floor(fx)
      const x1 = Math.min(columns - 1, x0 + 1)
      const tx = fx - x0
      const top = background[y0 * columns + x0]! * (1 - tx) + background[y0 * columns + x1]! * tx
      const bottom = background[y1 * columns + x0]! * (1 - tx) + background[y1 * columns + x1]! * tx
      const i = y * width + x
      out[i] = (gray[i]! * 245) / (top * (1 - ty) + bottom * ty)
    }
  }
  return out
}

/** Étire le contraste entre le 1er et le 90e centile. */
export function stretchContrast(gray: Uint8ClampedArray): Uint8ClampedArray {
  const histogram = new Uint32Array(256)
  for (const value of gray) histogram[value] = histogram[value]! + 1
  const low = percentile(histogram, gray.length, 0.01)
  const high = percentile(histogram, gray.length, 0.9)
  // Image presque unie : étirer ne ferait qu'amplifier le bruit.
  if (high - low < 24) return gray.slice()
  return gray.map((value) => ((value - low) * 255) / (high - low))
}

/** Seuillage adaptatif de Bradley : 0 = encre, 255 = papier. */
export function binarize(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  sensitivity = 0.15,
): Uint8ClampedArray {
  const stride = width + 1
  const integral = new Float64Array(stride * (height + 1))
  for (let y = 0; y < height; y++) {
    let sum = 0
    for (let x = 0; x < width; x++) {
      sum += gray[y * width + x]!
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1]! + sum
    }
  }
  const radius = Math.max(8, Math.round(width / 50))
  const out = new Uint8ClampedArray(gray.length)
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius) * stride
    const bottom = Math.min(height, y + radius + 1) * stride
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      const sum =
        integral[bottom + x1]! - integral[top + x1]! - integral[bottom + x0]! + integral[top + x0]!
      const mean = sum / (((x1 - x0) * (bottom - top)) / stride)
      out[y * width + x] = gray[y * width + x]! < mean * (1 - sensitivity) ? 0 : 255
    }
  }
  return out
}

/**
 * Inclinaison du texte en degrés (positive si les lignes descendent vers la droite).
 * Le bon angle est celui où le profil de projection est le plus contrasté.
 */
export function estimateSkew(binary: Uint8ClampedArray, width: number, height: number): number {
  const xs: number[] = []
  const ys: number[] = []
  // Les bords contiennent surtout la table ou l'ombre de la feuille.
  const marginX = Math.round(width * 0.06)
  const marginY = Math.round(height * 0.06)
  for (let y = marginY; y < height - marginY; y++) {
    for (let x = marginX; x < width - marginX; x++) {
      if (binary[y * width + x] === 0) {
        xs.push(x)
        ys.push(y)
      }
    }
  }
  if (xs.length < 200) return 0
  const step = Math.max(1, Math.floor(xs.length / 40_000))
  const offset = Math.ceil(width * Math.tan((MAX_SKEW * Math.PI) / 180)) + 1
  const score = (degrees: number): number => {
    const slope = Math.tan((degrees * Math.PI) / 180)
    const profile = new Uint32Array(height + 2 * offset + 2)
    for (let i = 0; i < xs.length; i += step) {
      const bin = Math.round(ys[i]! - xs[i]! * slope) + offset
      profile[bin] = profile[bin]! + 1
    }
    let total = 0
    for (let i = 1; i < profile.length; i++) total += (profile[i]! - profile[i - 1]!) ** 2
    return total
  }
  const search = (from: number, to: number, increment: number): number => {
    let best = 0
    let bestScore = -1
    for (let angle = from; angle <= to + 1e-9; angle += increment) {
      const value = score(angle)
      if (value > bestScore) {
        best = angle
        bestScore = value
      }
    }
    return best
  }
  const coarse = search(-MAX_SKEW, MAX_SKEW, 0.5)
  const fine = search(Math.max(-MAX_SKEW, coarse - 0.5), Math.min(MAX_SKEW, coarse + 0.5), 0.1)
  return Math.abs(fine) < 0.15 ? 0 : fine
}

/**
 * Efface les longs traits fins horizontaux et verticaux, que l'OCR lirait « | » ou « _ ».
 * Le masque vient de l'image binaire et s'applique aux deux images.
 */
export function removeRules(
  gray: Uint8ClampedArray,
  binary: Uint8ClampedArray,
  width: number,
  height: number,
): { gray: Uint8ClampedArray; binary: Uint8ClampedArray } {
  const mask = new Uint8Array(binary.length)
  const maxThickness = Math.max(6, Math.round(width / 200))
  const minRun = Math.max(60, Math.round(width / 24))

  /** `along` et `across` : pas mémoire dans le sens du trait et perpendiculairement. */
  const scan = (length: number, lanes: number, along: number, across: number): void => {
    const isThin = (index: number, lane: number): boolean => {
      let thickness = 1
      for (let k = 1; k <= maxThickness && lane >= k && binary[index - k * across] === 0; k++) thickness++
      for (let k = 1; k <= maxThickness && lane + k < lanes && binary[index + k * across] === 0; k++) thickness++
      return thickness <= maxThickness
    }
    const erase = (lane: number, from: number, to: number): void => {
      for (let i = from; i <= to; i++) {
        const index = lane * across + i * along
        if (!isThin(index, lane)) continue
        // Un pixel de marge pour emporter le bord flou du trait.
        for (let k = -1; k <= 1; k++) {
          if (lane + k >= 0 && lane + k < lanes) mask[index + k * across] = 1
        }
      }
    }
    for (let lane = 0; lane < lanes; lane++) {
      let start = -1
      let last = -1
      for (let i = 0; i <= length; i++) {
        if (i < length && binary[lane * across + i * along] === 0) {
          if (start < 0) start = i
          last = i
        } else if (start >= 0 && (i === length || i - last > 2)) {
          if (last - start + 1 >= minRun) erase(lane, start, last)
          start = -1
        }
      }
    }
  }
  scan(width, height, 1, width)
  scan(height, width, width, 1)

  const apply = (pixels: Uint8ClampedArray) => pixels.map((value, i) => (mask[i] === 1 ? 255 : value))
  return { gray: apply(gray), binary: apply(binary) }
}

/* ---------- Canvas ---------- */

interface Surface {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
}

/** Rend la main au navigateur entre deux étapes lourdes. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function createSurface(width: number, height: number): Surface {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new OcrError('engine', 'Ce navigateur ne peut pas traiter la photo.')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new OcrError('engine', 'La photo n’a pas pu être préparée.'))
      },
      type,
      quality,
    )
  })
}

function grayToBlob(gray: Uint8ClampedArray, width: number, height: number): Promise<Blob> {
  const { canvas, context } = createSurface(width, height)
  const image = context.createImageData(width, height)
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const value = gray[i]!
    image.data[p] = value
    image.data[p + 1] = value
    image.data[p + 2] = value
    image.data[p + 3] = 255
  }
  context.putImageData(image, 0, 0)
  return toBlob(canvas, 'image/png')
}

/** Dessine l'image tournée de `degrees` dans un canvas assez grand pour tout garder. */
function drawRotated(source: ImageBitmap, width: number, height: number, degrees: number): Surface {
  const angle = (degrees * Math.PI) / 180
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  const surface = createSurface(width * cos + height * sin, width * sin + height * cos)
  surface.context.translate(surface.canvas.width / 2, surface.canvas.height / 2)
  surface.context.rotate(angle)
  surface.context.drawImage(source, -width / 2, -height / 2, width, height)
  return surface
}

const readGray = ({ canvas, context }: Surface) =>
  toGray(context.getImageData(0, 0, canvas.width, canvas.height).data)

/** Photo redressée une fois pour toutes : les trois images rendues partagent cette géométrie. */
async function straighten(bitmap: ImageBitmap, rotation: number): Promise<Surface> {
  const finalWidth = rotation % 180 === 0 ? bitmap.width : bitmap.height
  const scale = Math.min(
    2, // Au-delà, agrandir n'ajoute aucun détail.
    TARGET_WIDTH / finalWidth,
    // Le redressement agrandit le canvas : jusqu'à ~30 % pour 8°.
    Math.sqrt((MAX_PIXELS * 0.75) / (bitmap.width * bitmap.height)),
  )
  const width = bitmap.width * scale
  const height = bitmap.height * scale

  const ratio = Math.min(1, 900 / Math.max(width, height))
  const small = drawRotated(bitmap, width * ratio, height * ratio, rotation)
  const { width: w, height: h } = small.canvas
  const skew = estimateSkew(binarize(flattenIllumination(readGray(small), w, h, 32), w, h), w, h)
  await pause()
  return drawRotated(bitmap, width, height, rotation - skew)
}

/**
 * Ouvre l'image en respectant son orientation EXIF. Certaines versions de Chrome (téléphones non
 * mis à jour) refusent la valeur « from-image » et lèvent une erreur : on retombe alors sur
 * l'élément <img>, qui applique l'orientation lui-même dans tous les navigateurs.
 */
async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Solution de repli ci-dessous.
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    if (!width || !height) throw new Error('image vide')
    const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)))
    const { canvas, context } = createSurface(width * scale, height * scale)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await createImageBitmap(canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function preprocess(
  file: Blob,
  rotation: 0 | 90 | 180 | 270,
): Promise<{ image: Blob; binarized: Blob; original: Blob }> {
  let bitmap: ImageBitmap
  try {
    bitmap = await decode(file)
  } catch (error) {
    throw new OcrError(
      'unreadable-image',
      'Cette image ne peut pas être ouverte. Essaie une photo JPEG ou PNG.',
      { cause: error },
    )
  }

  let upright: Surface
  try {
    upright = await straighten(bitmap, rotation)
  } finally {
    bitmap.close()
  }

  const { width, height } = upright.canvas
  const original = await toBlob(upright.canvas, 'image/jpeg', 0.85)
  const flat = flattenIllumination(readGray(upright), width, height)
  await pause()
  const contrasted = stretchContrast(flat)
  const binary = binarize(contrasted, width, height)
  await pause()
  const clean = removeRules(contrasted, binary, width, height)
  await pause()
  return {
    image: await grayToBlob(clean.gray, width, height),
    binarized: await grayToBlob(clean.binary, width, height),
    original,
  }
}
