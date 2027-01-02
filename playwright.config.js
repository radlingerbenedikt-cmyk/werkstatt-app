import { defineConfig, devices } from '@playwright/test'

// Browsertest der gebauten Demo (dist-demo). Vorher: npm run build:demo
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 10 * 60 * 1000,
  expect: { timeout: 15000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  outputDir: 'test-results/demo',
  use: { baseURL: 'http://localhost:4179', locale: 'de-DE', timezoneId: 'Europe/Berlin', actionTimeout: 20000, trace: 'retain-on-failure' },
  projects: [
    { name: 'pc', testIgnore: /geraete/ },
    { name: 'iphone', testMatch: /geraete|fahrzeugschein|halter/, use: { ...devices['iPhone 15'] } },   // Safari-Technik (WebKit), wie auf jedem iPhone und iPad
  ],
  webServer: {
    // Eigener Server statt vite preview, damit die Sicherheits-Header (_headers, CSP) mitgetestet werden
    command: 'node scripts/statisch-server.mjs dist-demo 4179',
    port: 4179,
    reuseExistingServer: !process.env.CI,
  },
})
