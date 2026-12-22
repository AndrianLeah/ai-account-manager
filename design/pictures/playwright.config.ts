import { defineConfig } from '@playwright/test'
import tests from '../../playwright.config.ts'

/** The pictures of the README: `npm run pictures`. */
export default defineConfig({
  ...tests,
  testDir: '.',
  use: { ...tests.use, trace: 'off', deviceScaleFactor: 2 },
})
