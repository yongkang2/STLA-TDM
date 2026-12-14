import { defineConfig } from '@playwright/test'

if (!process.env.STLA_TDM_BROWSER_URL || !process.env.STLA_TDM_BROWSER_SHARE)
  throw new Error('Run npm run test:browser so the service and data are isolated.')

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/browser.json' }]],
  use: {
    baseURL: process.env.STLA_TDM_BROWSER_URL,
    browserName: 'chromium',
    viewport: { width: 1440, height: 1000 },
    locale: 'en-US',
    timezoneId: 'Asia/Shanghai',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
