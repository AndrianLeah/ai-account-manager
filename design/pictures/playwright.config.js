import tests from '../../playwright.config.js'

/** The pictures of the README: `npm run pictures`. */
export default {
  ...tests,
  testDir: '.',
  use: { ...tests.use, trace: 'off', deviceScaleFactor: 2 },
}
