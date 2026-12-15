import { expect, test, type Page } from '@playwright/test'

/** Erreurs console collectées pendant tout le test. */
function watchConsole(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}
async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `débordement horizontal sur ${page.url()}`).toBeLessThanOrEqual(0)
}

test('parcours complet avec le vrai OCR sur le bulletin exemple', async ({ page }, info) => {
  const errors = watchConsole(page)
  page.on('console', (m) => m.text().startsWith('[ocr]') && console.log(m.text()))
  await page.addInitScript(() => localStorage.setItem('notesnap:debug', '1'))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Une photo')
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-1-landing.png`, fullPage: true })

  await page.goto('/app/scanner')
  await page.getByRole('button', { name: /exemple/i }).first().click()
  await page.getByRole('button', { name: /lire|analyser/i }).first().click()
  await expect(page).toHaveURL(/verification/, { timeout: 150_000 })
  const rows = page.locator('[data-row]')
  await expect(page.locator('h1')).toContainText('Vérifie', { timeout: 10_000 })
  const ocr = await rows.evaluateAll((els) =>
    els.map((el) => [...el.querySelectorAll('input')].map((i) => i.value).join(' | ')),
  )
  console.log('OCR lu :\n' + ocr.join('\n'))
  expect(await rows.count(), 'matières lues par l’OCR').toBe(5)

  // Comme l'élève : compléter ce que la lecture a laissé vide, d'après la photo.
  const expected: [string, string, string][] = [
    ['Mathématiques', '16,5', '4'], ['Physique', '15', '3'], ['SVT', '17', '2'],
    ['Français', '14,5', '4'], ['Anglais', '17', '2'],
  ]
  for (let i = 0; i < 5; i++) {
    const row = rows.nth(i)
    const inputs = row.locator('input')
    const current = await inputs.nth(0).inputValue()
    let known = expected.find((e) => e[0] === current)
    if (!known) {
      console.log(`Nom lu non reconnu : «${current}» → corrigé en Anglais`)
      await inputs.nth(0).fill('Anglais')
      known = expected[4]!
    }
    const [name, grade, coef] = known
    console.log(`Ligne ${name} : lu note=«${await inputs.nth(1).inputValue()}» coef=«${await inputs.nth(3).inputValue()}»`)
    if ((await inputs.nth(1).inputValue()) !== grade) await inputs.nth(1).fill(grade)
    if ((await inputs.nth(3).inputValue()) !== coef) await inputs.nth(3).fill(coef)
  }
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-2-verification.png`, fullPage: true })

  await page.getByRole('button', { name: /calculer/i }).first().click()
  await expect(page).toHaveURL(/resultat/)
  await expect(page.getByTestId('general-average')).toHaveText('15,80')
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-3-resultat.png`, fullPage: true })

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /pdf/i }).click()
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/)

  await page.getByRole('button', { name: /partager/i }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: /enregistrer/i }).click()
  await expect(page).toHaveURL(/historique\//)

  for (const path of ['/app', '/app/historique', '/app/statistiques', '/app/parametres', '/app/aide']) {
    await page.goto(path) // rechargement direct : vérifie aussi la réécriture SPA
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.screenshot({ path: `test-results/${info.project.name}-page${path.replaceAll('/', '-')}.png`, fullPage: true })
  }
  expect(errors).toEqual([])
})
