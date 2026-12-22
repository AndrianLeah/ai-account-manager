// The window without the program behind it: its real page, under its real content policy, talking
// to a stand-in that starts from what the program really says (state.json, which a Rust test keeps
// true). Every test also checks that nothing went wrong on the way.
import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { extname } from 'node:path'
import type {} from '../../src/backend.ts' // what `window.__TAURI__` is
import type { Account, Commands, Everything } from '../../src/rust.ts'
import { bytes, read, said } from '../files.ts'

type Command = keyof Commands
type Call = [name: string, taken?: unknown]

interface Fake {
  data: Everything
  /** What the window asked the program to do, apart from asking how things are. */
  calls: Call[]
  /** command → what it throws */
  fails: Partial<Record<Command, string>>
  /** command → what has to happen before it answers */
  holds: Partial<Record<Command, () => Promise<void>>>
  update: ReturnType<Commands['check_update']>
  change: (name: string, to: Partial<Account>) => void
  /** Makes a command wait for `release`. */
  hold: (command: Command) => void
  release?: () => void
  /** What a test noticed in the page. */
  seen: string[]
}
declare global {
  interface Window {
    /** What a test reads and changes in the page. */
    fake: Fake
  }
}

const config = JSON.parse(read('src-tauri/tauri.conf.json')) as { app: { security: { csp: string } } }
const TYPES: Partial<Record<string, string>> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
}
const HOME = 'http://window.test'

/** Runs in the page, so it can use nothing from outside of it. */
function standIn(data: Everything) {
  const find = (is: (account: Account) => boolean) => {
    const account = fake.data.accounts.find(is)
    if (!account) throw new Error('There is no such account')
    return account
  }
  const fake: Fake = {
    data,
    calls: [],
    fails: {},
    holds: {},
    update: { result: 'latest' },
    change: (name, to) =>
      Object.assign(
        find((a) => a.name === name),
        to,
      ),
    hold: (command) => {
      fake.holds[command] = () => new Promise((resolve) => (fake.release = resolve))
    },
    seen: [],
  }
  const commands: Commands = {
    state: () => {
      const answer = structuredClone(fake.data)
      fake.data.notice = null
      return answer
    },
    open: ({ id }) => void find((a) => a.id === id),
    add: ({ name, app, normal, look }) => {
      const id = `id-${fake.data.accounts.length + 1}`
      fake.data.accounts.push({ id, name, app, normal, ...look, status: 'new' })
      return id
    },
    edit: ({ id, name, look }) =>
      void Object.assign(
        find((a) => a.id === id),
        { name, ...look },
      ),
    remove: ({ id }) => void (fake.data.accounts = fake.data.accounts.filter((a) => a.id !== id)),
    set_view: ({ view }) => void (fake.data.view = view),
    check_update: () => fake.update,
    show_update: () => undefined,
    install_update: () => undefined,
  }
  const refuse = (why: string) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- Rust's errors are only text here too
    throw why
  }
  const invoke = async <C extends Command>(command: C, ...taken: Parameters<Commands[C]>) => {
    if (command !== 'state') fake.calls.push([command, taken[0]])
    if (!(command in commands)) refuse(`Command ${command} not found`)
    const run = commands[command] as (...taken: Parameters<Commands[C]>) => ReturnType<Commands[C]>
    // How things are is what they were when the window asked.
    const early = command === 'state' ? [run(...taken)] : []
    await fake.holds[command]?.()
    const fails = fake.fails[command]
    if (fails) refuse(fails)
    const [answer = run(...taken)] = early
    return answer
  }
  const act = (name: string) => () => {
    fake.calls.push([name])
    return Promise.resolve()
  }
  const buttons = { minimize: act('minimize'), toggleMaximize: act('toggleMaximize'), close: act('close') }
  window.fake = fake
  window.__TAURI__ = { core: { invoke }, window: { getCurrentWindow: () => buttons } }
}

interface Tools {
  /** Opens the window. `change` may change what the program says, and `before` runs in the page first. */
  start: (change?: (data: Everything) => void, before?: () => void) => Promise<void>
  calls: () => Promise<Call[]>
  /** Changes the stand-in while the window is open. */
  fake: (change: () => void) => Promise<void>
}

export const test = base.extend<Tools>({
  start: async ({ page }, use) => {
    const wrong: string[] = []
    page.on('console', (message) => message.type() === 'error' && wrong.push(message.text()))
    page.on('pageerror', (error) => wrong.push(String(error)))
    page.on('request', (request) => request.url().startsWith(HOME) || wrong.push(`asked for ${request.url()}`))
    await page.route(`${HOME}/**`, (route) => {
      const name = new URL(route.request().url()).pathname
      const type = TYPES[extname(name)] ?? 'text/plain'
      const headers = { 'content-type': type, 'content-security-policy': config.app.security.csp }
      return route.fulfill({ body: bytes(`ui${name}`), headers })
    })
    await use(async (change, before) => {
      const data = said()
      data.view.check_at_start = false // it has a test of its own
      change?.(data)
      await page.addInitScript(standIn, data)
      if (before) await page.addInitScript(before)
      await page.goto(`${HOME}/index.html`)
    })
    expect(wrong).toEqual([])
  },
  calls: async ({ page }, use) => use(() => page.evaluate(() => window.fake.calls)),
  fake: async ({ page }, use) => use((change) => page.evaluate(change)),
})

export { expect }

/** What `start` takes for an account to be different from the start. */
export const having = (name: string, change: Partial<Account>) => (data: Everything) => {
  for (const account of data.accounts) if (account.name === name) Object.assign(account, change)
}

export const account = (page: Page, name: string) =>
  page.locator('.account', { has: page.locator('.account-name').getByText(name, { exact: true }) })
export const openMenu = async (page: Page, name: string) => {
  await account(page, name).hover()
  await page.getByRole('button', { name: `More for ${name}` }).click()
}
export const edit = async (page: Page, name: string) => {
  await openMenu(page, name)
  await page.getByRole('menuitem', { name: 'Edit' }).click()
}

/** Where something is. It has to be on the screen. */
export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error(`${String(locator)} is not on the screen`)
  return box
}
