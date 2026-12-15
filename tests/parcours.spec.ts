import { expect, test, type Page } from '@playwright/test'

const EXPECTED: [string, string, string][] = [
  ['mathematiques', '16,5', '4'],
  ['physique', '15', '3'],
  ['svt', '17', '2'],
  ['francais', '14,5', '4'],
  ['anglais', '17', '2'],
]
const deburr = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

function watchConsole(page: Page) {
  const errors: string[] = []
  // « Estimating resolution as N » : message de diagnostic de Tesseract, émis en console.error.
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Estimating resolution') && errors.push(m.text()))
  page.on('console', (m) => m.text().startsWith('[ocr]') && console.log(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}
async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `débordement horizontal sur ${page.url()}`).toBeLessThanOrEqual(0)
}
async function readRows(page: Page) {
  const rows = page.locator('[data-row]')
  return rows.evaluateAll((els) =>
    els.map((el) => [...el.querySelectorAll('input')].map((i) => (i as HTMLInputElement).value)),
  ) as Promise<string[][]>
}
/** Charge une image dans l'écran d'importation puis lance la lecture. */
async function scan(page: Page, image: string | null) {
  await page.addInitScript(() => localStorage.setItem('notesnap:debug', '1'))
  await page.goto('/app/scanner')
  if (image) await page.locator('input[type=file]').first().setInputFiles(image)
  else await page.getByRole('button', { name: /exemple/i }).first().click()
  await page.getByRole('button', { name: /lire les notes/i }).click()
  await expect(page).toHaveURL(/verification/, { timeout: 170_000 })
  await expect(page.locator('h1')).toContainText('Vérifie')
}

// Lecture seule, sans aucune saisie : ce que l'OCR lit réellement, image par image.
for (const [label, image] of [
  ['exemple net', null],
  ['exemple difficile (incliné 3,5°, flou, éclairage inégal)', 'tests/fixtures/bulletin-difficile.jpg'],
] as const) {
  test(`lecture OCR seule : ${label}`, async ({ page }, info) => {
    watchConsole(page)
    await scan(page, image)
    const lines = await readRows(page)
    console.log(`Lu (${label}) :\n` + lines.map((l) => `${l[0]} | ${l[1]} | ${l[3]}`).join('\n'))
    const right = EXPECTED.filter(([name, grade, coef]) =>
      lines.some((l) => deburr(l[0] ?? '') === name && l[1] === grade && l[3] === coef),
    ).length
    console.log(`LIGNES JUSTES (${label}) [${info.project.name}] : ${right}/${EXPECTED.length}`)
    info.annotations.push({ type: 'lignes-justes', description: `${right}/${EXPECTED.length}` })
    await page.screenshot({ path: `test-results/${info.project.name}-lecture-${label.slice(0, 6)}.png`, fullPage: true })
    // Garde-fou contre une régression : l'objectif reste 5/5.
    expect(right).toBeGreaterThanOrEqual(3)
    // Le nom de l'élève, lu en haut du bulletin (le bulletin d'exemple garde son titre fixe).
    const name = await page.getByTestId('analysis-title').inputValue()
    console.log(`NOM LU (${label}) [${info.project.name}] : « ${name} »`)
    if (image) expect(name.toLowerCase()).toContain('exemple')
  })
}

test('parcours complet : lecture, correction, résultat, PDF, partage, historique', async ({ page }, info) => {
  const errors = watchConsole(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Une photo')
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-1-landing.png`, fullPage: true })

  await scan(page, null)
  await noHorizontalOverflow(page)
  // Comme l'élève : compléter d'après la photo ce que la lecture a laissé faux ou vide.
  const rows = page.locator('[data-row]')
  const count = await rows.count()
  for (let i = 0; i < count; i++) {
    const inputs = rows.nth(i).locator('input')
    const read = deburr(await inputs.nth(0).inputValue())
    const known = EXPECTED.find((e) => e[0] === read) ?? EXPECTED[4]!
    if (read !== known[0]) await inputs.nth(0).fill('Anglais')
    if ((await inputs.nth(1).inputValue()) !== known[1]) await inputs.nth(1).fill(known[1])
    if ((await inputs.nth(3).inputValue()) !== known[2]) await inputs.nth(3).fill(known[2])
  }
  await page.screenshot({ path: `test-results/${info.project.name}-2-verification.png`, fullPage: true })

  await page.getByRole('button', { name: /calculer/i }).first().click()
  await expect(page).toHaveURL(/resultat/)
  await expect(page.getByTestId('general-average')).toHaveText('15,80')
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-3-resultat.png`, fullPage: true })

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /pdf/i }).click()
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/)

  await page.getByRole('button', { name: /partager/i }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.screenshot({ path: `test-results/${info.project.name}-4-partage.png` })
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: /enregistrer/i }).click()
  await expect(page).toHaveURL(/historique\//)

  for (const path of ['/app', '/app/historique', '/app/statistiques', '/app/parametres', '/app/aide']) {
    await page.goto(path) // rechargement direct : vérifie aussi la réécriture SPA
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `test-results/${info.project.name}-page${path.replaceAll('/', '-')}.png`, fullPage: true })
  }
  expect(errors).toEqual([])
})

test('landing : la 3e puce reste lisible dès le début de l’animation', async ({ page }) => {
  await page.goto('/')
  const covered = await page.evaluate(() => {
    const el = [...document.querySelectorAll('li, p, span')].find((e) => e.textContent?.trim() === 'Tu vérifies avant le calcul')
    if (!el) return 'puce introuvable'
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return hit && (el === hit || el.contains(hit) || hit.contains(el)) ? null : `recouverte par ${hit?.className}`
  })
  expect(covered).toBeNull()
})

test.describe('connexion lente', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'émulation réseau via CDP')
  // Le bridage CDP ne s'applique pas aux requêtes du service worker : on le coupe pour mesurer le réseau lent.
  test.use({ serviceWorkers: 'block' })

  test('l’exemple et les pages montrent un état de chargement, et un échec propose Réessayer', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page)
    await page.goto('/app/scanner')
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 600, downloadThroughput: 40 * 1024, uploadThroughput: 40 * 1024,
    })
    const example = page.getByRole('button', { name: /exemple/i }).first()
    await example.click()
    await expect(example).toBeDisabled()
    await expect(example).toContainText('Chargement')
    await expect(page.getByRole('button', { name: /lire les notes/i })).toBeVisible({ timeout: 120_000 })
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
    })

    // Une page dont le fichier ne se charge pas : message clair, puis reprise.
    await page.route('**/assets/HistoryView-*.js', (route) => route.abort())
    await page.getByRole('link', { name: /historique/i }).first().click()
    await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible({ timeout: 20_000 })
    await page.unroute('**/assets/HistoryView-*.js')
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Historique')
  })
})

test.describe('PWA', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'service worker : Chromium')

  test('manifeste valide, icônes servies, et l’app rouvre hors connexion', async ({ page, context }) => {
    await page.goto('/app/aide')
    const href = await page.locator('link[rel=manifest]').getAttribute('href')
    const manifest = await (await page.request.get(href!)).json()
    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('/app')
    for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok(), icon.src).toBe(true)

    // Le service worker prend la main, puis un rechargement remplit le cache.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Aide')
    await context.setOffline(false)
  })
})

test.describe('caméra', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'caméra factice : Chromium')
  test.use({ permissions: ['camera'] })

  test('le viseur s’ouvre, capture une image et lance la lecture', async ({ page }) => {
    await page.goto('/app/scanner')
    await page.getByRole('button', { name: /filmer le bulletin/i }).click()
    const viseur = page.getByRole('dialog', { name: /filmer/i })
    await expect(viseur).toBeVisible()
    const declencheur = viseur.getByRole('button', { name: /capturer/i })
    await expect(declencheur).toBeEnabled({ timeout: 20_000 })
    await declencheur.click()
    await expect(page).toHaveURL(/\/analyse/, { timeout: 30_000 })
    await expect(viseur).toBeHidden()
  })

  test('l’adresse ?camera=1 ouvre directement le viseur, qui se ferme au clic', async ({ page }) => {
    await page.goto('/app/scanner?camera=1')
    await expect(page.getByRole('dialog', { name: /filmer/i })).toBeVisible()
    await page.getByRole('button', { name: /fermer la caméra/i }).click()
    await expect(page.getByRole('dialog', { name: /filmer/i })).toBeHidden()
  })
})

test('la feuille de style est bien appliquée (pas de page sans style)', async ({ page }) => {
  await page.goto('/')
  const fonte = await page.evaluate(() => getComputedStyle(document.body).fontFamily)
  expect(fonte).toContain('Figtree')
  // Le texte réservé aux lecteurs d'écran doit être réduit à 1 pixel, pas affiché.
  const largeur = await page.evaluate(() => {
    const el = document.querySelector('.sr-only') as HTMLElement | null
    return el ? el.getBoundingClientRect().width : -1
  })
  expect(largeur).toBeGreaterThanOrEqual(0)
  expect(largeur).toBeLessThanOrEqual(2)
})

test('la lecture marche quand le navigateur refuse imageOrientation « from-image » (Chrome non mis à jour)', async ({ page }) => {
  watchConsole(page)
  await page.addInitScript(() => {
    const original = window.createImageBitmap.bind(window) as (...args: unknown[]) => Promise<ImageBitmap>
    window.createImageBitmap = ((image: unknown, options?: { imageOrientation?: string }) => {
      if (options?.imageOrientation === 'from-image') {
        return Promise.reject(new TypeError("The provided value 'from-image' is not a valid enum value of type ImageOrientation."))
      }
      return original(image, options)
    }) as typeof window.createImageBitmap
  })
  await scan(page, 'tests/fixtures/bulletin-difficile.jpg')
  expect((await readRows(page)).length).toBeGreaterThanOrEqual(3)
})

test.describe('lecture par IA (serveur simulé)', () => {
  // page.route ne voit pas les requêtes qui passent par le service worker : on le coupe pour simuler le serveur.
  test.use({ serviceWorkers: 'block' })

  test('sans clé sur le serveur, aucun bouton « Relire avec l’IA »', async ({ page }) => {
    watchConsole(page)
    await scan(page, 'tests/fixtures/bulletin-difficile.jpg')
    await expect(page.getByTestId('ai-reread')).toHaveCount(0)
  })

  test('avec une clé, le bouton relit la photo et remplace les lignes', async ({ page }) => {
    const errors = watchConsole(page)
    let envoi: { type: string; octets: number } | null = null
    await page.route('**/api/lire', async (route) => {
      const request = route.request()
      if (request.method() === 'GET') return route.fulfill({ json: { disponible: true } })
      envoi = { type: request.headers()['content-type'] ?? '', octets: request.postDataBuffer()?.length ?? 0 }
      return route.fulfill({
        json: {
          eleve: 'Marie Ngono', periode: 'trim1', bareme: 20, moyenne: null,
          matieres: [
            { nom: 'Mathématiques', note: 16.5, bareme: null, coefficient: 4, lu: 'Maths 16,5 4' },
            { nom: 'Anglais', note: null, bareme: null, coefficient: 2, lu: 'Anglais ?? 2' },
          ],
        },
      })
    })
    await scan(page, 'tests/fixtures/bulletin-difficile.jpg')
    const card = page.getByTestId('ai-reread')
    await expect(card).toBeVisible()
    await expect(card).toContainText('envoyée à un service externe')
    await card.getByRole('button', { name: /relire avec l.ia/i }).click()

    await expect(page.locator('[data-row]')).toHaveCount(2)
    const rows = await readRows(page)
    expect(rows[0]?.slice(0, 2)).toEqual(['Mathématiques', '16,5'])
    expect(rows[1]?.[0]).toBe('Anglais')
    await expect(page.locator('[data-row]').nth(1)).toContainText('Note illisible')
    // La légende ne doit plus affirmer que la photo est restée dans le navigateur.
    await expect(page.getByText('Ta photo, envoyée à une IA pour la relecture')).toBeVisible()
    await expect(page.getByText('Ta photo, traitée dans ton navigateur')).toHaveCount(0)
    expect(envoi).not.toBeNull()
    expect(envoi!.type).toMatch(/^image\//)
    expect(envoi!.octets).toBeGreaterThan(1000)
    expect(errors).toEqual([])
  })

  test('une erreur du serveur est expliquée sans perdre la lecture locale', async ({ page }) => {
    watchConsole(page)
    await page.route('**/api/lire', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { disponible: true } })
        : route.fulfill({ status: 429, json: { erreur: 'limite', message: 'Trop de lectures pour le moment, réessaie plus tard.' } }),
    )
    await scan(page, 'tests/fixtures/bulletin-difficile.jpg')
    const before = await readRows(page)
    await page.getByRole('button', { name: /relire avec l.ia/i }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Trop de lectures' })).toBeVisible()
    expect(await readRows(page)).toEqual(before)
  })
})
