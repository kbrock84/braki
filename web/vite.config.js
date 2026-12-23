import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  build: { target: 'esnext' },
  plugins: [{
    name: 'braki-shell',
    transformIndexHtml(html) {
      const shell = readFileSync(new URL('./.generated/shell.html', import.meta.url), 'utf8')
      return html.replace('<!-- blood-shell -->', () => shell)
    },
  }],
  server: {
    host: '127.0.0.1',
    // CLI pairing depends on matching the exact origin.
    port: Number(process.env.PORT || 4173),
    strictPort: true,
  },
})
