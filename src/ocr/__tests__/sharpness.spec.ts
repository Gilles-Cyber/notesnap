import { describe, expect, it } from 'vitest'
import { sharpness } from '../sharpness'

const W = 32
const H = 32
const checker = Array.from({ length: W * H }, (_, i) => ((i % W >> 2) + (Math.floor(i / W) >> 2)) % 2 * 255)

/** Moyenne de chaque pixel avec ses voisins : un flou simple. */
function blur(gray: number[]): number[] {
  return gray.map((_, i) => {
    const x = i % W
    const y = Math.floor(i / W)
    let sum = 0
    let n = 0
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const px = x + dx
        const py = y + dy
        if (px < 0 || py < 0 || px >= W || py >= H) continue
        sum += gray[py * W + px]!
        n++
      }
    }
    return sum / n
  })
}

describe('sharpness', () => {
  it('vaut 0 sur un à-plat', () => {
    expect(sharpness(Array.from({ length: W * H }, () => 128), W, H)).toBe(0)
  })
  it('classe une image nette au-dessus de la même image floue', () => {
    expect(sharpness(checker, W, H)).toBeGreaterThan(sharpness(blur(checker), W, H) * 2)
  })
  it('ne plante pas sur une image trop petite', () => {
    expect(sharpness([1], 1, 1)).toBe(0)
  })
})
