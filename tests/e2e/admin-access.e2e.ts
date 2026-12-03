import { expect, test } from '@playwright/test'
import { testPassword } from './admin-helpers'

test('public pages show only the correct turn analysis and IBGE maps', async ({ page }) => {
  const errors: string[] = []
  let tseRequests = 0
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('https://resultados.tse.jus.br/**', (route) => {
    ++tseRequests
    return route.abort()
  })
  await page.clock.install()
  for (const [path, turn, url] of [
    ['/', '1', 'data/municipios.json'],
    ['/segundo-turno/', '2', 'data/municipios-2t.json'],
  ]) {
    await page.goto(path)
    await expect(page.locator('#public-analysis')).toHaveAttribute('data-round', turn)
    await expect(page.locator('.page-title')).toHaveText(`${turn}º turno 2026 por município`)
    await expect(page.locator('#municipios')).toHaveAttribute('data-url', url)
    await expect(page.locator('[data-chart="regions"] svg')).toBeVisible()
    await expect(page.locator('[data-chart="band-renda"] svg')).toBeVisible()
    await expect(page.locator('#chart-scatter svg')).toBeVisible()
    await page.getByRole('tab', { name: 'Mapa', exact: true }).click()
    await expect(page.locator('#chart-map svg')).toBeVisible()
    await expect(page.locator('#live-dashboard, #vote-comparison, #swing-rankings')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('ao vivo')
    await expect(page.locator('body')).toContainText('Metodologia e limites')
    await page.clock.runFor(125_000)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
  expect(tseRequests).toBe(0)
})

test('protects admin HTML and JSON, rejects cross-origin login, and logs out', async ({
  page,
  baseURL,
}) => {
  const json = await page.request.get('/admin/data/votes.json')
  expect(json.status()).toBe(401)
  expect(json.headers()['cache-control']).toContain('no-store')
  for (const path of ['/data/comparacao-turnos.json', '/data/admin/votes.json', '/.env'])
    expect((await page.request.get(path)).status()).toBe(404)
  await page.goto('/admin/')
  await expect(page).toHaveURL(/\/admin\/login\//)
  await expect(page.locator('#vote-comparison')).toHaveCount(0)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
  const foreign = await page.request.post('/admin/login/', {
    form: { password: testPassword },
    headers: { Origin: 'https://attacker.example', 'Sec-Fetch-Site': 'same-origin' },
    maxRedirects: 0,
  })
  expect(foreign.status()).toBe(403)
  await page.locator('#admin-password').fill('wrong-password')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Senha incorreta')
  await page.locator('#admin-password').fill(testPassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(new URL('/admin/', baseURL!).href)
  await expect(page.locator('#vote-comparison')).toBeVisible()
  const cookie = (await page.context().cookies()).find(
    (cookie) => cookie.name === 'eleicoes_admin',
  )!
  expect(cookie.httpOnly).toBe(true)
  expect(cookie.sameSite).toBe('Strict')
  expect(cookie.path).toBe('/admin')
  const privateData = await page.request.get('/admin/data/votes.json')
  expect(privateData.status()).toBe(200)
  expect(privateData.headers()['cache-control']).toContain('no-store')
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/login\//)
  expect((await page.request.get('/admin/data/votes.json')).status()).toBe(401)
  await page.goto('/comparar-turnos/')
  await expect(page).toHaveURL(/\/admin\/login\//)
})
