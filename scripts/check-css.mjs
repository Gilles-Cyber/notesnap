// Vérifie que le CSS construit reste lisible par des navigateurs anciens.
// Un navigateur qui ne connaît pas @layer ignore toutes les règles qu'il contient : page sans style.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = new URL('../dist/assets/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const files = readdirSync(dir).filter((name) => name.endsWith('.css'))
if (files.length === 0) {
  console.error('Aucun fichier CSS dans dist/assets : lance « npm run build » avant.')
  process.exit(1)
}
const css = files.map((name) => readFileSync(join(dir, name), 'utf8')).join('\n')

const forbidden = [
  [/@layer\b/, '@layer (ignoré en bloc par Chrome < 99, Safari < 15.4)'],
  [/@media\s*\(\s*width\s*[<>]=?/, 'requête « width >= » (Chrome < 104, Safari < 16.4)'],
]
const required = [
  [/\.sr-only[^{]*\{/, 'la classe .sr-only'],
  [/font-family/, 'une police'],
]
let failed = false
for (const [pattern, label] of forbidden) {
  if (pattern.test(css)) {
    console.error(`CSS trop récent : ${label}`)
    failed = true
  }
}
for (const [pattern, label] of required) {
  if (!pattern.test(css)) {
    console.error(`CSS incomplet : ${label} a disparu`)
    failed = true
  }
}
console.log(`CSS vérifié : ${files.join(', ')} (${Math.round(css.length / 1024)} Ko)`)
process.exit(failed ? 1 : 0)
