import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [svelte()],
  server: {
    host: '127.0.0.1',
    // CLI pairing depends on matching the exact origin.
    port: Number(process.env.PORT || 4173),
    strictPort: true,
  },
})
