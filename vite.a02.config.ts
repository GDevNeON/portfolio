import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { excludeReviewAssets } from './scripts/foundation-public'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [react(), excludeReviewAssets()],
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: {
    outDir: 'dist-a02',
    rollupOptions: { input: fileURLToPath(new URL('./a02.html', import.meta.url)) },
  },
})
