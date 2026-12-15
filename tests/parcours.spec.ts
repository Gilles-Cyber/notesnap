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
