import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { sealData, unsealData } from 'iron-session'

export const SESSION_SECONDS = 8 * 60 * 60
export const COOKIE_NAME = 'eleicoes_admin'
export interface AdminConfig {
  password: string
  secret: string
  origin: string
  secure: boolean
}
export function adminConfig(env: Record<string, string | undefined>): AdminConfig | undefined {
  const password = env.ADMIN_PASSWORD
  const secret = env.ADMIN_SESSION_SECRET
  if (!password || password.length < 16 || !secret || secret.length < 32 || !env.ADMIN_ORIGIN)
    return
  try {
    const url = new URL(env.ADMIN_ORIGIN)
    if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) return
    if (
      url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
      return
    return { password, secret, origin: url.origin, secure: url.protocol === 'https:' }
  } catch {
    return
  }
}
export function correctPassword(value: string, config: AdminConfig) {
  const hash = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(hash(value), hash(config.password))
}
const passwordVersion = (config: AdminConfig) =>
  createHmac('sha256', config.secret).update(config.password).digest('hex')
export async function newSession(config: AdminConfig, now = Date.now()) {
  return sealData(
    { role: 'admin', version: passwordVersion(config), expires: now + SESSION_SECONDS * 1000 },
    { password: config.secret, ttl: SESSION_SECONDS },
  )
}
export async function validSession(
  cookie: string | undefined,
  config: AdminConfig,
  now = Date.now(),
) {
  if (!cookie || cookie.length > 4096) return false
  try {
    const value = await unsealData<{ role?: string; version?: string; expires?: number }>(cookie, {
      password: config.secret,
      ttl: SESSION_SECONDS,
    })
    return (
      value.role === 'admin' &&
      value.version === passwordVersion(config) &&
      typeof value.expires === 'number' &&
      value.expires > now &&
      value.expires <= now + SESSION_SECONDS * 1000
    )
  } catch {
    return false
  }
}
export function safeNext(value: string | null, config: AdminConfig) {
  try {
    const url = new URL(value ?? '/admin/', config.origin)
    if (
      url.origin === config.origin &&
      (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) &&
      !/^\/admin\/(login|logout|data)(\/|$)/.test(url.pathname)
    )
      return url.pathname + url.search
  } catch {
    /* Invalid targets return to the comparison. */
  }
  return '/admin/'
}
export class LoginLimiter {
  private entries = new Map<string, { attempts: number; until: number }>()
  constructor(
    private max = 5,
    private windowMs = 15 * 60_000,
  ) {}
  retryAfter(key: string, now = Date.now()) {
    if (this.entries.size >= 10_000 && !this.entries.has(key)) key = 'overflow'
    const entry = this.entries.get(key)
    return entry && entry.until > now && entry.attempts >= this.max
      ? Math.ceil((entry.until - now) / 1000)
      : 0
  }
  fail(key: string, now = Date.now()) {
    for (const [k, entry] of this.entries) if (entry.until <= now) this.entries.delete(k)
    if (this.entries.size >= 10_000 && !this.entries.has(key)) key = 'overflow'
    const entry = this.entries.get(key)
    this.entries.set(
      key,
      entry && entry.until > now
        ? { ...entry, attempts: entry.attempts + 1 }
        : { attempts: 1, until: now + this.windowMs },
    )
  }
  clear(key: string) {
    this.entries.delete(key)
  }
}
export const loginLimiter = new LoginLimiter()

export async function readPassword(request: Request): Promise<string | null> {
  if (
    !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') ||
    !request.body
  )
    return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > 8192) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
    const body = new Uint8Array(length)
    let offset = 0
    for (const chunk of chunks) {
      body.set(chunk, offset)
      offset += chunk.length
    }
    const password = new URLSearchParams(new TextDecoder().decode(body)).get('password')
    return password && password.length <= 1024 ? password : null
  } finally {
    reader.releaseLock()
  }
}
