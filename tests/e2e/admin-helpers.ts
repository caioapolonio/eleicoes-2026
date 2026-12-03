import { expect, type Page } from '@playwright/test'

export const testPassword = process.env.E2E_ADMIN_PASSWORD ?? 'test-only-admin-password-2026'
export const testSecret =
  'test-only-session-secret-not-for-production-2026-abcdefghijklmnopqrstuvwxyz'
export async function signIn(page: Page) {
  const origin = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173'
  const response = await page.request.post('/admin/login/', {
    form: { password: testPassword },
    headers: { Origin: origin },
    maxRedirects: 0,
  })
  expect(response.status()).toBe(303)
}
