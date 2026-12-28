import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  base: '/quest-driven-development/tools/',
  plugins: [svelte()],
  build: { outDir: 'dist/tools' },
})
