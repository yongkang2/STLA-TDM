import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), {
    name: 'development-preview-title',
    apply: 'serve',
    transformIndexHtml: (html) => html.replace('<title>STLA-TDM</title>', '<title>Development Preview - STLA-TDM</title>'),
  }],
  build: {
    outDir: '../server/wwwroot',
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-dom', test: /[\\/]node_modules[\\/](react-dom|scheduler)[\\/]/ },
            { name: 'react-router', test: /[\\/]node_modules[\\/]react-router[\\/]/ },
            { name: 'glisse', test: /[\\/]node_modules[\\/]glisse[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: process.env.STLA_TDM_DEV_API || 'http://127.0.0.1:5180',
        // The API validates the browser's Origin against the original Host.
        changeOrigin: false,
      },
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 30000,
  },
})
