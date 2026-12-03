import { expect, test } from '@playwright/test'
import { signIn } from './admin-helpers'

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('uses archived municipal votes, filters exact equality separately from zero, and exports CSV', async ({
  page,
}) => {
  await page.goto('/admin/')
  await expect(page.locator('#vote-source-date')).toContainText(
    '5.571 municípios e 186 localidades',
  )
  await page.locator('#vote-change').selectOption('same')
  await expect(page.locator('#vote-table tbody tr')).toHaveCount(9)
  await page.getByRole('button', { name: 'ARNEIROZ · CE', exact: true }).click()
  await expect(
    page.locator('#vote-city-detail [data-candidate="22"] .vote-bar-row strong'),
  ).toHaveText(['1.157', '1.157'])
  await expect(page.locator('#vote-city-detail [data-candidate="22"]')).toContainText(
    '0 votos de diferença',
  )
  const downloading = page.waitForEvent('download')
  await page.locator('#vote-download').click()
  const download = await downloading
  const stream = await download.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk))
  expect(Buffer.concat(chunks).toString('utf8')).toMatch(
    /"ARNEIROZ";CE;"\d{5}";\d+;\d+;-?\d+;1157;1157;0/,
  )
  await page.locator('#vote-change').selectOption('zero')
  await expect(page.locator('#vote-empty')).toBeVisible()
  await page.locator('#vote-change').selectOption('all')
  await page.locator('#vote-search').fill('macapa')
  await page.locator('#vote-uf').selectOption('ap')
  await expect(page.locator('#vote-table tbody tr')).toHaveCount(1)
  await expect(page.locator('#vote-table tbody')).toContainText('−3.785')
})

test('compares states and overseas with stored counts and percentage points', async ({ page }) => {
  await page.goto('/admin/')
  await expect(page.locator('#vote-national [data-candidate="13"]')).toContainText('+10.376.694')
  await page.locator('#vote-level').selectOption('state')
  await expect(page.locator('#vote-count')).toContainText('27 de 27')
  await page.locator('#vote-search').fill('ceara')
  await page.getByRole('button', { name: 'Ceará · CE', exact: true }).click()
  await expect(page.locator('#vote-city-title')).toHaveText('Ceará · CE')
  await expect(page.locator('#vote-city-detail [data-candidate="13"]')).toContainText('p.p.')
  await expect(page.locator('#vote-city-sources a').first()).toHaveAttribute(
    'href',
    /\/ce-c0001-e006257-u.json$/,
  )
  await page.locator('#vote-search').fill('')
  await page.locator('#vote-uf').selectOption('zz')
  await page.locator('#vote-level').selectOption('city')
  await expect(page.locator('#vote-count')).toContainText('186 de 186')
  await page.locator('#vote-search').fill('toquio')
  await expect(page.locator('#vote-table tbody tr')).toHaveCount(1)
})

test('admin makes no TSE calls during navigation or after several polling intervals', async ({
  page,
}) => {
  let tseRequests = 0
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).hostname.endsWith('tse.jus.br')) {
      ++tseRequests
      return route.abort()
    }
    return route.continue()
  })
  await page.clock.install()
  await page.goto('/admin/')
  await expect(page.locator('#vote-table tbody tr')).toHaveCount(40)
  await page.clock.runFor(125_000)
  await page.locator('#vote-level').selectOption('state')
  await page.clock.runFor(65_000)
  await page.goto('/admin/apuracao/')
  await expect(page).toHaveURL(/\/admin\/$/)
  expect(tseRequests).toBe(0)
  await expect(page.locator('#vote-refresh, #live-dashboard')).toHaveCount(0)
})
