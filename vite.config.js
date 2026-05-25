import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // dist/ is reserved for the BlackPrint brand kit. Production output goes to build/
    outDir: 'build',
  },
  resolve: {
    alias: {
      '@brand': '/dist', // import from brand kit: @brand/assets/logo-light.png
    },
  },
})
