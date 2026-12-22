import { defineConfig, devices } from '@playwright/test'

// The window is Edge's engine on Windows and WebKit on a Mac and on Linux. Without a downloaded
// browser, PLAYWRIGHT_CHANNEL says which installed one to use.
const windows = process.platform === 'win32'
const channel = process.env.PLAYWRIGHT_CHANNEL ?? (windows ? 'msedge' : undefined)
const engine = process.env.PLAYWRIGHT_ENGINE ?? (windows || channel ? 'chromium' : 'webkit')
const viewport = { width: 1000, height: 700 }
const onGitHub = Boolean(process.env.CI)

export default defineConfig({
  testDir: 'tests/ui',
  // The first tests also wait for the engine to get going, which on a new computer took 12 seconds
  // once. What a test expects still has to happen within five.
  timeout: onGitHub ? 60_000 : 15_000,
  expect: { timeout: 5000 },
  fullyParallel: true,
  workers: 4,
  forbidOnly: onGitHub,
  reporter: 'list',
  use: { viewport, reducedMotion: 'reduce', trace: 'retain-on-failure' },
  projects: [
    engine === 'webkit'
      ? { name: 'webkit', use: { ...devices['Desktop Safari'], viewport } }
      : { name: 'chromium', use: { ...(channel && { channel }) } },
  ],
})
