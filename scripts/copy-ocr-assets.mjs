// Copie le moteur OCR et les langues dans public/ocr : rien n'est chargé depuis un CDN.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const modules = join(root, 'node_modules')
const target = join(root, 'public', 'ocr')

function fail(message) {
  console.error(`[ocr] ${message}`)
  process.exit(1)
}

function copy(from, to) {
  if (!existsSync(from)) fail(`Fichier introuvable : ${from}. Lance d'abord « npm install ».`)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
}

copy(join(modules, 'tesseract.js', 'dist', 'worker.min.js'), join(target, 'worker.min.js'))

const core = join(modules, 'tesseract.js-core')
if (!existsSync(core)) fail(`Dossier introuvable : ${core}. Lance d'abord « npm install ».`)
const cores = readdirSync(core).filter((name) => /^tesseract-core.*lstm.*\.wasm(\.js)?$/.test(name))
if (!cores.some((name) => name.endsWith('.wasm.js'))) {
  fail(`Aucun fichier tesseract-core*lstm*.wasm.js dans ${core}.`)
}
for (const name of cores) copy(join(core, name), join(target, 'core', name))

for (const lang of ['fra', 'eng']) {
  const file = `${lang}.traineddata.gz`
  const base = join(modules, '@tesseract.js-data', lang)
  const source = ['4.0.0_best_int', '4.0.0']
    .map((folder) => join(base, folder, file))
    .find((path) => existsSync(path))
  if (!source) fail(`${file} introuvable dans ${base}.`)
  copy(source, join(target, 'lang', file))
}

console.log(`[ocr] ${cores.length + 3} fichiers copiés dans public/ocr`)
