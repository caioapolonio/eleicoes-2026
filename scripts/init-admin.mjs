import { randomBytes } from 'node:crypto'
import { readFile, writeFile, chmod } from 'node:fs/promises'

const path = new URL('../.env', import.meta.url)
let original = await readFile(path, 'utf8').catch((error) => {
  if (error.code === 'ENOENT') return ''
  throw error
})
for (const [key, value] of Object.entries({
  ADMIN_PASSWORD: randomBytes(24).toString('base64url'),
  ADMIN_SESSION_SECRET: randomBytes(48).toString('base64url'),
  ADMIN_ORIGIN: 'http://127.0.0.1:4323',
})) {
  if (!new RegExp(`^${key}=`, 'm').test(original)) original += `\n${key}=${value}\n`
}
await writeFile(path, original, { mode: 0o600 })
await chmod(path, 0o600)
console.log('Configuração local salva no .env (permissão 600). Nenhum segredo foi exibido.')
