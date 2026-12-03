// @ts-check
import { defineConfig } from 'astro/config'
import node from '@astrojs/node'

// https://astro.build/config
export default defineConfig({
  site: 'https://eleicoes-2026.caioapolonio.dev',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  security: {
    allowedDomains: [
      { hostname: 'eleicoes-2026.caioapolonio.dev' },
      { hostname: '127.0.0.1' },
      { hostname: 'localhost' },
    ],
  },
})
