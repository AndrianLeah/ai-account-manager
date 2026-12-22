// Drives the program that was built (`npm run build`, on Windows): its real window, commands and
// permissions. It works in a temporary folder, with a stand-in instead of the apps: the
// accounts and the apps on this computer are never touched.
import { chromium } from '@playwright/test'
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

assert.equal(process.platform, 'win32', 'the window can only be driven on Windows')
const root = fileURLToPath(new URL('../../', import.meta.url))
const program = process.argv[2] ?? join(root, 'src-tauri/target/release/ai-account-manager.exe')
const temp = mkdtempSync(join(tmpdir(), 'ai-account-manager-'))
// The user's folder has to look like a real one, or Windows doesn't open the page in the window.
const user = join(temp, 'user')
const [data, local, roaming] = [join(temp, 'data'), join(user, 'AppData/Local'), join(user, 'AppData/Roaming')]
const step = (text) => console.log(`  ${text}`)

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

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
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
      const page = browser.contexts()[0].pages()[0]
      await page.locator('.account').first().waitFor()
      const stop = async () => {
        await browser.close()
        if (running.exitCode === null) running.kill()
        while (running.exitCode === null && running.signalCode === null) await sleep(50)
      }
      return { page, stop, pid: running.pid }
    } catch (error) {
      if (running.exitCode !== null)
        throw new Error(`the program closed by itself (${running.exitCode})`, { cause: error })
      if (Date.now() > latest) {
        running.kill()
        throw new Error('the window opened no port for this test: is it run by an administrator?', { cause: error })
      }
      await sleep(250)
    }
  }
}

const account = (page, name) => page.locator('.account', { has: page.locator('.account-name', { hasText: name }) })
const status = (page, name, text) => account(page, name).filter({ hasText: text }).waitFor({ timeout: 8000 })
/** What a command answers when the page calls it by itself, without the interface. */
const call = (page, command, args) =>
  page.evaluate(
    ([command, args]) =>
      window.__TAURI__.core.invoke(command, args).then(
        (value) => ({ value }),
        (error) => ({ error: String(error) }),
      ),
    [command, args],
  )

async function add(page, name, app) {
  await page.locator('#new-account').click()
  await page.locator('[name=name]').fill(name)
  await page.locator('dialog').getByRole('button', { name: app, exact: true }).click()
  await page.locator('#dialog-ok').click()
  await status(page, name, 'Running')
  const prefix = `${app.toLowerCase().replace(' ', '')}-`
  const folder = readdirSync(join(data, 'accounts')).find((n) => n.startsWith(prefix))
  return join(data, 'accounts', folder)
}

let window
try {
  window = await start()
  let { page } = window
  const wrong = []
  page.on('pageerror', (error) => wrong.push(String(error)))
  assert.equal(await page.locator('.account').count(), 3)
  step('the normal sign-ins of the three apps are on the list')

  const claude = await add(page, 'Throwaway', 'Claude')
  const codex = await add(page, 'Another', 'Codex')
  const vscode = await add(page, 'Editor', 'VS Code')
  step('new accounts open, and are seen running')
  assert.equal(readFileSync(join(claude, 'heard.txt'), 'utf8'), '')
  const [home, folder] = [join(codex, 'home'), join(codex, 'window')]
  const heard = readFileSync(join(folder, 'heard.txt'), 'utf8').split('\n').sort()
  assert.deepEqual(heard, [`CODEX_ELECTRON_USER_DATA_PATH=${folder}`, `CODEX_HOME=${home}`])
  const [codeWindow, shared, claudeFolder] = ['window', 'shared', 'claude'].map((name) => join(vscode, name))
  assert.deepEqual(readFileSync(join(codeWindow, 'heard.txt'), 'utf8').split('\n').sort(), [
    '--reuse-window',
    `--shared-data-dir=${shared}`,
    `CLAUDE_CONFIG_DIR=${claudeFolder}`,
  ])
  assert.match(readFileSync(join(codeWindow, 'User/settings.json'), 'utf8'), /15/)
  assert.equal(readFileSync(join(claudeFolder, 'CLAUDE.md'), 'utf8'), 'Be kind.')
  step('each app gets its own folder, and nothing of what this program was told')

  const { value: said } = await call(page, 'state')
  assert.ok(!JSON.stringify(said).includes('accounts\\\\'), 'the window is not told where the folders are')
  const { id } = said.accounts.find((a) => a.name === 'Throwaway')
  assert.match((await call(page, 'remove', { id })).error, /Quit Claude/)
  writeFileSync(join(claude, 'quit'), '')
  writeFileSync(join(folder, 'quit'), '')
  writeFileSync(join(codeWindow, 'quit'), '')
  await status(page, 'Throwaway', 'Closed')
  await status(page, 'Editor', 'Closed')
  step('an account cannot be removed while it runs, and is seen closing')

  const look = (avatar, colour) => ({ look: { avatar, colour } })
  assert.match((await call(page, 'edit', { id, name: 'Throwaway', ...look('../../x', null) })).error, /avatar/)
  assert.match((await call(page, 'edit', { id, name: 'Throwaway', ...look('initials', null) })).error, /colour/)
  assert.deepEqual(await call(page, 'edit', { id, name: 'Renamed', ...look('initials', '#123456') }), { value: null })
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
  for (const command of commands) assert.match((await call(page, command, {})).error, /not allowed|not found/, command)
  step('wrong looks and every command that is not its own are refused')

  const blocked = await page.evaluate(async () => {
    const tries = {
      fetch: fetch('https://example.com').then(
        () => 'loaded',
        () => 'blocked',
      ),
      image: new Promise((resolve) => {
        const image = new Image()
        image.onload = () => resolve('loaded')
        image.onerror = () => resolve('blocked')
        image.src = 'https://example.com/favicon.ico'
      }),
      code: new Promise((resolve) => {
        const script = document.createElement('script')
        script.textContent = 'window.ran = true'
        document.head.append(script)
        resolve(window.ran ? 'loaded' : 'blocked')
      }),
      // Later, on its own: code that the debugger runs directly is let off this rule.
      eval: new Promise((resolve) => {
        setTimeout(() => {
          try {
            resolve(new Function('return "loaded"')())
          } catch {
            resolve('blocked')
          }
        })
      }),
    }
    return Object.fromEntries(
      await Promise.all(Object.entries(tries).map(async ([name, answer]) => [name, await answer])),
    )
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
    $ids = @(${window.pid})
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

  await window.stop()
  window = await start()
  page = window.page
  await status(page, 'Renamed', 'Closed')
  const again = (await call(page, 'state')).value.accounts.find((a) => a.id === id)
  assert.deepEqual([again.avatar, again.colour], ['initials', '#123456'])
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
  await window?.stop()
  for (const account of existsSync(join(data, 'accounts')) ? readdirSync(join(data, 'accounts')) : []) {
    for (const place of ['', 'window']) {
      const folder = join(data, 'accounts', account, place)
      if (existsSync(folder)) writeFileSync(join(folder, 'quit'), '')
    }
  }
  await sleep(500)
  rmSync(temp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
