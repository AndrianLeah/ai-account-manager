// The window without the program behind it: its real page, under its real content policy, talking
// to a stand-in that starts from what the program really says (state.json, which a Rust test keeps
// true). Every test also checks that nothing went wrong on the way.
import { test as base, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'

const file = (name) => new URL(`../../${name}`, import.meta.url)
const json = (name) => JSON.parse(readFileSync(file(name)))
const policy = json('src-tauri/tauri.conf.json').app.security.csp
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }
const HOME = 'http://window.test'

/** Runs in the page. `window.fake` is what a test reads and changes. */
function standIn(data) {
  const fake = (window.fake = {
    data,
    calls: [],
    /** command → what it throws */
    fails: {},
    /** command → what has to happen before it answers */
    holds: {},
    update: { result: 'latest' },
  })
  const find = (id) => fake.data.accounts.find((a) => a.id === id)
  const commands = {
    state: () => {
      const answer = structuredClone(fake.data)
      fake.data.notice = null
      return answer
    },
    open: ({ id }) => void find(id),
    add: ({ name, app, normal, look }) => {
      const id = `id-${fake.data.accounts.length + 1}`
      fake.data.accounts.push({ id, name, app, normal, ...look, status: 'new' })
      return id
    },
    edit: ({ id, name, look }) => void Object.assign(find(id), { name, ...look }),
    remove: ({ id }) => void (fake.data.accounts = fake.data.accounts.filter((a) => a.id !== id)),
    set_view: ({ view }) => void (fake.data.view = view),
    check_update: () => fake.update,
    show_update: () => {},
    install_update: () => {},
  }
  const invoke = async (command, args) => {
    if (command !== 'state') fake.calls.push([command, args])
    if (!(command in commands)) throw `Command ${command} not found`
    const answer = command === 'state' && commands.state()
    await fake.holds[command]?.()
    if (fake.fails[command]) throw fake.fails[command]
    return answer || commands[command](args)
  }
  const act = (name) => () => fake.calls.push([name])
  const buttons = Object.fromEntries(['minimize', 'toggleMaximize', 'close'].map((name) => [name, act(name)]))
  window.__TAURI__ = { core: { invoke }, window: { getCurrentWindow: () => buttons } }
}

export const test = base.extend({
  /** Opens the window. `change` gets what the program says and may change it. */
  start: async ({ page }, use) => {
    const wrong = []
    page.on('console', (message) => message.type() === 'error' && wrong.push(message.text()))
    page.on('pageerror', (error) => wrong.push(String(error)))
    page.on('request', (request) => request.url().startsWith(HOME) || wrong.push(`asked for ${request.url()}`))
    await page.route(`${HOME}/**`, (route) => {
      const name = new URL(route.request().url()).pathname
      const headers = { 'content-type': TYPES[extname(name)], 'content-security-policy': policy }
      return route.fulfill({ body: readFileSync(file(`ui${name}`)), headers })
    })
    await use(async (change = () => {}, before = () => {}) => {
      const data = json('tests/ui/state.json')
      data.view.check_at_start = false // it has a test of its own
      change(data)
      await page.addInitScript(standIn, data)
      await page.addInitScript(before)
      await page.goto(`${HOME}/index.html`)
    })
    expect(wrong).toEqual([])
  },
  /** What the window asked the program to do, apart from asking how things are. */
  calls: async ({ page }, use) => use(() => page.evaluate(() => window.fake.calls)),
  /** Changes the stand-in while the window is open. */
  fake: async ({ page }, use) => use((change, value) => page.evaluate(change, value)),
})

export { expect }

export const account = (page, name) =>
  page.locator('.account', { has: page.locator('.account-name').getByText(name, { exact: true }) })
export const openMenu = async (page, name) => {
  await account(page, name).hover()
  await page.getByRole('button', { name: `More for ${name}` }).click()
}
export const edit = async (page, name) => {
  await openMenu(page, name)
  await page.getByRole('menuitem', { name: 'Edit' }).click()
}
