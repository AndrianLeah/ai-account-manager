// Drives the program that was built (`npm run build`, on Windows): its real window, commands and
// permissions. It works in a temporary folder, with a stand-in instead of the apps: the
// accounts and the apps on this computer are never touched.
import { chromium, type Page } from '@playwright/test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import type {} from '../../src/backend.ts' // what `window.__TAURI__` is

assert.equal(process.platform, 'win32', 'the window can only be driven on Windows')
const root = fileURLToPath(new URL('../../', import.meta.url))
const program = process.argv[2] ?? join(root, 'src-tauri/target/release/ai-account-manager.exe')
const temp = mkdtempSync(join(tmpdir(), 'ai-account-manager-'))
// The user's folder has to look like a real one, or Windows doesn't open the page in the window.
const user = join(temp, 'user')
const [data, local, roaming] = [join(temp, 'data'), join(user, 'AppData/Local'), join(user, 'AppData/Roaming')]
const step = (text: string) => console.log(`  ${text}`)

const apps = join(local, 'Microsoft/WindowsApps')
mkdirSync(apps, { recursive: true })
const standIn = join(temp, 'stand-in.exe')
execFileSync('rustc', ['--edition=2021', '-o', standIn, join(root, 'tests/window/stand-in.rs')])
for (const name of ['claude-desktop.exe', 'chatgpt-desktop.exe']) copyFileSync(standIn, join(apps, name))
const code = join(local, 'Programs/Microsoft VS Code')
mkdirSync(code, { recursive: true })
copyFileSync(standIn, join(code, 'Code.exe'))
// The user's own settings and rules, which a new VS Code account starts with.
mkdirSync(join(roaming, 'Code/User'), { recursive: true })
writeFileSync(join(roaming, 'Code/User/settings.json'), '{ "editor.fontSize": 15 }')
mkdirSync(join(user, '.claude'), { recursive: true })
writeFileSync(join(user, '.claude/CLAUDE.md'), 'Be kind.')
// Of the three apps, only Claude has been used.
mkdirSync(join(local, 'Claude-Data/claude_1'), { recursive: true })
writeFileSync(join(local, 'Claude-Data/claude_1/Local State'), '{}')

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => {
        if (address && typeof address === 'object') resolve(address.port)
        else reject(new Error('there is no free port'))
      })
    })
  })

// The test gets into the window through a port that the web view opens when it is told so. Run by
// an administrator, as on GitHub, it listens only to a policy of the computer: ci.yml sets that
// one, and gives its port here.
const policyPort = Number(process.env.WINDOW_TEST_PORT)

async function start() {
  const port = policyPort || (await freePort())
  const env = {
    ...process.env,
    AI_ACCOUNT_MANAGER_FOLDER: data,
    LOCALAPPDATA: local,
    APPDATA: roaming,
    USERPROFILE: user,
    WEBVIEW2_USER_DATA_FOLDER: join(temp, 'webview'),
    ...(!policyPort && { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` }),
    // As if it were started from a terminal inside each of the apps.
    CLAUDECODE: '1',
    CLAUDE_CODE_MESSAGING_TOKEN: 'secret',
    CODEX_ELECTRON_USER_DATA_PATH: 'C:/secret',
    CODEX_HOME: 'C:/secret',
    VSCODE_GIT_IPC_HANDLE: 'secret',
  }
  const running = spawn(program, { env, stdio: 'ignore' })
  const latest = Date.now() + 30_000
  for (;;) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
      const page = browser.contexts()[0]?.pages()[0]
      if (!page) throw new Error('the window has no page yet')
      await page.locator('.account').first().waitFor()
      const stop = async () => {
        await browser.close()
        if (running.exitCode === null) running.kill()
        while (running.exitCode === null && running.signalCode === null) await sleep(50)
      }
      return { page, stop, pid: running.pid }
    } catch (error) {
      if (running.exitCode !== null)
        throw new Error(`the program closed by itself (${running.exitCode}): is another one open?`, { cause: error })
      if (Date.now() > latest) {
        running.kill()
        throw new Error('the window opened no port for this test: is it run by an administrator?', { cause: error })
      }
      await sleep(250)
    }
  }
}

const account = (page: Page, name: string) =>
  page.locator('.account', { has: page.locator('.account-name', { hasText: name }) })
const status = (page: Page, name: string, text: string) =>
  account(page, name).filter({ hasText: text }).waitFor({ timeout: 8000 })
const said = (page: Page) => page.evaluate(() => window.__TAURI__.core.invoke('state'))
/** Why a command is refused when the page calls it by itself, without the interface. Null when it isn't. */
const refused = (page: Page, command: string, args: object) =>
  page.evaluate(
    ([command, args]) => {
      const invoke = window.__TAURI__.core.invoke as (command: string, args: object) => Promise<unknown>
      return invoke(command, args).then(
        () => null,
        (error: unknown) => String(error),
      )
    },
    [command, args] as const,
  )
const mustRefuse = async (page: Page, command: string, args: object, why: RegExp) =>
  assert.match((await refused(page, command, args)) ?? 'it was done', why, command)

async function add(page: Page, name: string, app: string) {
  await page.locator('#new-account').click()
  await page.locator('[name=name]').fill(name)
  await page.locator('dialog').getByRole('button', { name: app, exact: true }).click()
  await page.locator('#dialog-ok').click()
  await status(page, name, 'Running')
  const prefix = `${app.toLowerCase().replace(' ', '')}-`
  const folder = readdirSync(join(data, 'accounts')).find((n) => n.startsWith(prefix))
  assert.ok(folder, `the folder of ${name}`)
  return join(data, 'accounts', folder)
}

let open: Awaited<ReturnType<typeof start>> | undefined
try {
  open = await start()
  let { page } = open
  const wrong: string[] = []
  page.on('pageerror', (error) => wrong.push(String(error)))
  assert.deepEqual(await page.locator('.account-name').allTextContents(), ['Claude'])
  writeFileSync(join(roaming, 'Code/Local State'), '{}')
  await status(page, 'VS Code', 'Closed')
  step('only the apps that have been used are on the list, each as soon as it is')

  const claude = await add(page, 'Throwaway', 'Claude')
  const codex = await add(page, 'Another', 'Codex')
  const vscode = await add(page, 'Editor', 'VS Code')
  step('new accounts open, and are seen running')
  assert.equal(readFileSync(join(claude, 'heard.txt'), 'utf8'), '')
  const [home, folder] = [join(codex, 'home'), join(codex, 'window')]
  const heard = readFileSync(join(folder, 'heard.txt'), 'utf8').split('\n').sort()
  assert.deepEqual(heard, [`CODEX_ELECTRON_USER_DATA_PATH=${folder}`, `CODEX_HOME=${home}`])
  const [codeWindow, shared, claudeFolder] = [join(vscode, 'window'), join(vscode, 'shared'), join(vscode, 'claude')]
  assert.deepEqual(readFileSync(join(codeWindow, 'heard.txt'), 'utf8').split('\n').sort(), [
    '--reuse-window',
    `--shared-data-dir=${shared}`,
    `CLAUDE_CONFIG_DIR=${claudeFolder}`,
  ])
  assert.match(readFileSync(join(codeWindow, 'User/settings.json'), 'utf8'), /15/)
  assert.equal(readFileSync(join(claudeFolder, 'CLAUDE.md'), 'utf8'), 'Be kind.')
  step('each app gets its own folder, and nothing of what this program was told')

  // This Codex has an id that no app has, so Windows finds nothing to start.
  const main = join(local, 'Packages/OpenAI.Codex_test/LocalCache/Roaming/Codex/web/Codex')
  mkdirSync(main, { recursive: true })
  writeFileSync(join(main, 'Local State'), '{}')
  await status(page, 'Codex', 'Closed')
  const normal = (await said(page)).accounts.find((a) => a.app === 'codex' && a.normal)
  assert.ok(normal)
  await mustRefuse(page, 'open', { id: normal.id }, /^Codex couldn't be opened/)
  assert.ok(
    !existsSync(join(apps, 'chatgpt-desktop.alone')),
    'its alias would open another Codex beside the normal one',
  )
  step('the normal Codex is opened by Windows, as from the Start menu')

  const all = await said(page)
  assert.ok(!JSON.stringify(all).includes('accounts\\\\'), 'the window is not told where the folders are')
  const id = all.accounts.find((a) => a.name === 'Throwaway')?.id
  assert.ok(id)
  await mustRefuse(page, 'remove', { id }, /Quit Claude/)
  writeFileSync(join(claude, 'quit'), '')
  writeFileSync(join(folder, 'quit'), '')
  writeFileSync(join(codeWindow, 'quit'), '')
  await status(page, 'Throwaway', 'Closed')
  await status(page, 'Editor', 'Closed')
  step('an account cannot be removed while it runs, and is seen closing')

  const look = (avatar: string, colour: string | null) => ({ id, name: 'Renamed', look: { avatar, colour } })
  await mustRefuse(page, 'edit', look('../../x', null), /avatar/)
  await mustRefuse(page, 'edit', look('initials', null), /colour/)
  assert.equal(await refused(page, 'edit', look('initials', '#123456')), null)
  await status(page, 'Renamed', 'Closed')
  const commands = [
    'plugin:window|create',
    'plugin:webview|create_webview_window',
    'plugin:window|set_title',
    'plugin:fs|read_text_file',
    'plugin:shell|open',
    'plugin:event|emit',
    'read_folder',
  ]
  for (const command of commands) await mustRefuse(page, command, {}, /not allowed|not found/)
  step('wrong looks and every command that is not its own are refused')

  const blocked = await page.evaluate(async () => {
    type Answer = 'loaded' | 'blocked'
    const image = new Promise<Answer>((resolve) => {
      const image = new Image()
      image.onload = () => resolve('loaded')
      image.onerror = () => resolve('blocked')
      image.src = 'https://example.com/favicon.ico'
    })
    const script = document.createElement('script')
    script.textContent = 'window.ran = true'
    document.head.append(script)
    // Later, on its own: code that the debugger runs directly is let off this rule.
    const evaluated = new Promise<Answer>((resolve) => {
      setTimeout(() => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-implied-eval -- just what has to be refused
          new Function('return true')
          resolve('loaded')
        } catch {
          resolve('blocked')
        }
      })
    })
    return {
      fetch: await fetch('https://example.com').then(
        () => 'loaded',
        () => 'blocked',
      ),
      image: await image,
      code: 'ran' in window ? 'loaded' : 'blocked',
      eval: await evaluated,
    }
  })
  assert.deepEqual(blocked, { fetch: 'blocked', image: 'blocked', code: 'blocked', eval: 'blocked' })
  await page.evaluate(() => void (location.href = 'https://example.com'))
  await sleep(500)
  assert.equal(new URL(page.url()).hostname, 'tauri.localhost')
  const connections = execFileSync('powershell.exe', [
    '-NoProfile',
    '-Command',
    `$ErrorActionPreference = 'Stop'
    $all = Get-CimInstance Win32_Process
    $ids = @(${open.pid})
    do { $n = $ids.Count; $ids = @($ids + ($all | ? { $ids -contains $_.ParentProcessId }).ProcessId | select -Unique) } while ($ids.Count -gt $n)
    Get-NetTCPConnection | ? { $ids -contains $_.OwningProcess -and $_.State -in 'Established', 'SynSent' } | % { $_.RemoteAddress }`,
  ])
  const reached = connections.toString().trim().split(/\s+/)
  assert.ok(reached.includes('127.0.0.1'), 'the connection of this test itself has to be seen')
  assert.deepEqual(
    reached.filter((address) => address !== '127.0.0.1'),
    [],
  )
  step('the window loads nothing from outside, goes nowhere else, and nothing is connected')
  assert.deepEqual(wrong, [])

  await open.stop()
  open = await start()
  page = open.page
  await status(page, 'Renamed', 'Closed')
  const again = (await said(page)).accounts.find((a) => a.id === id)
  assert.deepEqual([again?.avatar, again?.colour], ['initials', '#123456'])
  const saved = readFileSync(join(data, 'accounts.json'), 'utf8')
  assert.ok(!/token|secret|password/i.test(saved))
  step('after a restart everything is as it was, and only names, folders and looks are saved')

  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT })
  console.log('The window works.')
} catch (error) {
  // Said here, or trouble with the clean-up below would hide it.
  console.error(error)
  process.exitCode = 1
} finally {
  await open?.stop()
  for (const account of existsSync(join(data, 'accounts')) ? readdirSync(join(data, 'accounts')) : []) {
    for (const place of ['', 'window']) {
      const folder = join(data, 'accounts', account, place)
      if (existsSync(folder)) writeFileSync(join(folder, 'quit'), '')
    }
  }
  await sleep(500)
  rmSync(temp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
