import { defineConfig, devices } from '@playwright/test'

// The window is Edge's engine on Windows and WebKit on a Mac and on Linux. Without a downloaded
// browser, PLAYWRIGHT_CHANNEL says which installed one to use.
const windows = process.platform === 'win32'
const channel = process.env.PLAYWRIGHT_CHANNEL ?? (windows ? 'msedge' : undefined)
const engine = process.env.PLAYWRIGHT_ENGINE ?? (windows || channel ? 'chromium' : 'webkit')

export default defineConfig({
  testDir: 'tests/ui',
  timeout: 15_000,
  fullyParallel: true,
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce', trace: 'retain-on-failure' },
  projects: [
    engine === 'webkit'
      ? { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1000, height: 700 } } }
      : { name: 'chromium', use: { channel } },
  ],
})
