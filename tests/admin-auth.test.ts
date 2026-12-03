import { expect, test } from 'bun:test'
import {
  adminConfig,
  correctPassword,
  LoginLimiter,
  newSession,
  readPassword,
  safeNext,
  SESSION_SECONDS,
  validSession,
} from '../src/server/admin-auth'
const env = {
  ADMIN_PASSWORD: 'test-admin-password-2026',
  ADMIN_SESSION_SECRET: 'test-session-secret-abcdefghijklmnopqrstuvwxyz-2026',
  ADMIN_ORIGIN: 'https://example.org',
}
const config = adminConfig(env)!
test('admin fails closed when credentials are absent, weak or origin is invalid', () => {
  expect(adminConfig({})).toBeUndefined()
  expect(adminConfig({ ...env, ADMIN_PASSWORD: 'short' })).toBeUndefined()
  expect(adminConfig({ ...env, ADMIN_SESSION_SECRET: 'short' })).toBeUndefined()
  expect(adminConfig({ ...env, ADMIN_ORIGIN: 'http://example.org' })).toBeUndefined()
  expect(adminConfig({ ...env, ADMIN_ORIGIN: 'https://example.org/path' })).toBeUndefined()
  expect(adminConfig({ ...env, ADMIN_ORIGIN: 'http://127.0.0.1:4323' })?.secure).toBe(false)
  expect(config.secure).toBe(true)
  expect(correctPassword(env.ADMIN_PASSWORD, config)).toBe(true)
  expect(correctPassword('incorrect', config)).toBe(false)
})
test('encrypted sessions reject tampering, expiry, wrong secrets and password rotation', async () => {
  const now = Date.now()
  const token = await newSession(config, now)
  expect(token).not.toContain(env.ADMIN_PASSWORD)
  expect(await validSession(token, config, now)).toBe(true)
  expect(await validSession(token, config, now + SESSION_SECONDS * 1000)).toBe(false)
  expect(await validSession('X' + token.slice(1), config, now)).toBe(false)
  expect(await validSession(token, { ...config, password: 'changed-password-2026' }, now)).toBe(
    false,
  )
  expect(
    await validSession(
      token,
      { ...config, secret: 'other-secret-abcdefghijklmnopqrstuvwxyz-2026' },
      now,
    ),
  ).toBe(false)
  expect(await validSession(undefined, config, now)).toBe(false)
})
test('post-login redirects stay within admin pages', () => {
  for (const path of [
    'https://attacker.org',
    '//attacker.org',
    '/admin/login/',
    '/admin/data/votes.json',
    '/segundo-turno/',
  ])
    expect(safeNext(path, config)).toBe('/admin/')
  expect(safeNext('/admin/apuracao/?uf=ce', config)).toBe('/admin/apuracao/?uf=ce')
})
test('password attempts expire and successful authentication clears the limit', () => {
  const limit = new LoginLimiter(5, 60_000)
  for (let i = 0; i < 5; i++) limit.fail('ip1', 1000)
  expect(limit.retryAfter('ip1', 1000)).toBe(60)
  expect(limit.retryAfter('ip2', 1000)).toBe(0)
  expect(limit.retryAfter('ip1', 61_001)).toBe(0)
  limit.clear('ip1')
  expect(limit.retryAfter('ip1', 1000)).toBe(0)
})
test('login accepts only a bounded URL encoded password body', async () => {
  const request = (body: string, contentType = 'application/x-www-form-urlencoded') =>
    new Request('https://example.org/admin/login/', {
      method: 'POST',
      headers: { 'content-type': contentType },
      body,
    })
  expect(await readPassword(request('password=hello%26world'))).toBe('hello&world')
  expect(await readPassword(request('password='))).toBeNull()
  expect(await readPassword(request('password=' + 'a'.repeat(9000)))).toBeNull()
  expect(await readPassword(request('password=test', 'application/json'))).toBeNull()
})
