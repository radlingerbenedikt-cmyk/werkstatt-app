import { defineConfig } from '@playwright/test'

// Praxistests: die echte App (nicht die Demo) gegen ein nachgebautes Supabase. Aufruf: npm run test:praxis
export default defineConfig({
  testDir: 'tests/praxis',
  timeout: 4 * 60 * 1000,
  expect: { timeout: 10000 },
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  outputDir: 'test-results/praxis',
  use: { baseURL: 'http://localhost:4189', locale: 'de-DE', timezoneId: 'Europe/Berlin', actionTimeout: 10000, trace: 'retain-on-failure', viewport: { width: 1360, height: 900 } },
})
