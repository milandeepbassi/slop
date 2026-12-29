import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { addBridge } from './scripts/frame.mjs'

export default defineConfig(async () => {
  const catalog = JSON.parse(await readFile('public/catalog.json','utf8'))
  return {
  define: {__SLOP_BUNDLED__: JSON.stringify(catalog)},
  plugins: [
    react(),
    {
      name: 'preview-games',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const path = req.url.split('?')[0]
          if (!/^\/games\/[a-zA-Z0-9_-]+\/index\.html$/.test(path)) return next()
          try {
            const html = await readFile(resolve('public' + path), 'utf8')
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(addBridge(html))
          } catch { next() }
        })
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    proxy: { '/api': { target: process.env.SLOP_API || 'http://127.0.0.1:8787', changeOrigin: false } },
  },
  build: { target: 'es2022' },
  }
})
