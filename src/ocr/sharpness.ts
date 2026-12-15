/**
 * Netteté d'une image en niveaux de gris : énergie moyenne du gradient.
 * Plus c'est net, plus la valeur est haute ; un à-plat uniforme vaut 0.
 * Sert à garder la meilleure image parmi plusieurs prises d'une même scène.
 */
export function sharpness(gray: ArrayLike<number>, width: number, height: number): number {
  if (width < 2 || height < 2) return 0
  let sum = 0
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const here = gray[y * width + x]!
      const dx = gray[y * width + x + 1]! - here
      const dy = gray[(y + 1) * width + x]! - here
      sum += dx * dx + dy * dy
    }
  }
  return sum / ((width - 1) * (height - 1))
}
