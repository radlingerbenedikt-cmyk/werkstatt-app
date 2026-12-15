import { defineConfig } from '@playwright/test'

// Browsertest der gebauten Demo (dist-demo). Vorher: npm run build:demo
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 10 * 60 * 1000,
  expect: { timeout: 15000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: 'http://localhost:4179', locale: 'de-DE', timezoneId: 'Europe/Berlin', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx vite preview --outDir dist-demo --port 4179 --strictPort',
    port: 4179,
    reuseExistingServer: !process.env.CI,
  },
})
