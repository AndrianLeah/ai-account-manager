// Takes the README's pictures from the real window, with accounts that don't exist, dark and light.
import { writeFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { Account, Everything } from '../../src/rust.ts'
import { boxOf, test } from '../../tests/ui/fake.ts'

const here = (name: string) => new URL(name, import.meta.url)

const ACCOUNTS: (Pick<Account, 'name' | 'app' | 'avatar' | 'status'> & Partial<Account>)[] = [
  { name: 'Work', app: 'claude', avatar: 'fox', status: 'running' },
  { name: 'Personal', app: 'claude', avatar: 'cat', status: 'running' },
  { name: 'Code', app: 'codex', avatar: 'robot', status: 'running' },
  { name: 'Studio', app: 'vscode', avatar: 'bloom', colour: '#4468b8', status: 'closed' },
  { name: 'Side project', app: 'claude', avatar: 'knight', status: 'closed' },
  { name: 'Client', app: 'codex', avatar: 'initials', colour: '#a59ddb', status: 'closed' },
]
const accounts = (count: number) => (data: Everything) => {
  data.accounts = ACCOUNTS.slice(0, count).map((account, i) => ({
    id: `id-${i}`,
    colour: null,
    normal: !i,
    ...account,
  }))
  data.version = '0.1.0'
}

/** Runs in the page: PNG to WebP, with round corners and a thin edge, so that a light window shows on a white page. */
async function finish({ png, radius, edge }: { png: string; radius: number; edge: string }) {
  const image = new Image()
  image.src = `data:image/png;base64,${png}`
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw')
  context.beginPath()
  context.roundRect(0, 0, image.width, image.height, radius)
  context.clip()
  context.drawImage(image, 0, 0)
  context.lineWidth = 4
  context.strokeStyle = edge
  context.stroke()
  return canvas.toDataURL('image/webp', 0.9).replace(/^.*,/, '')
}

interface Shown {
  /** What the picture is of. Without it, the whole window. */
  part?: string
  radius?: number
}
async function save(page: Page, name: string, theme: 'dark' | 'light', { part, radius = 12 }: Shown = {}) {
  await page.mouse.move(0, 0)
  // Whole pixels, inwards: nothing of what is behind the part.
  const box = await boxOf(page.locator(part ?? 'html'))
  const [x, y] = [Math.ceil(box.x), Math.ceil(box.y)]
  const clip = { x, y, width: Math.floor(box.x + box.width) - x, height: Math.floor(box.y + box.height) - y }
  const png = await page.screenshot({ animations: 'disabled', clip })
  const blank = await page.context().newPage()
  const edge = theme === 'dark' ? '#ffffff26' : '#0000001f'
  const webp = await blank.evaluate(finish, { png: png.toString('base64'), radius: radius * 2, edge })
  writeFileSync(here(`${name}-${theme}.webp`), webp, 'base64')
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme })

    test('accounts', async ({ page, start }) => {
      await page.setViewportSize({ width: 1000, height: 660 })
      await start(accounts(6))
      await page.getByText('Client').waitFor()
      await save(page, 'accounts', theme)
    })

    test('how it works', async ({ page }) => {
      await page.goto(here('how-it-works.html').href)
      await save(page, 'how-it-works', theme, { part: 'main' })
    })

    test('new account', async ({ page, start }) => {
      await start(accounts(1))
      await page.getByRole('button', { name: 'New account' }).click()
      await page.getByRole('textbox', { name: 'Name' }).fill('Personal')
      await page.getByRole('radio', { name: 'Cat', exact: true }).click()
      await save(page, 'new-account', theme, { part: '#dialog', radius: 16 })
    })

    test('both open', async ({ page, start }) => {
      await page.setViewportSize({ width: 800, height: 440 })
      await start(accounts(2))
      await page.getByText('Personal').waitFor()
      await save(page, 'both-open', theme)
    })

    test('list', async ({ page, start }) => {
      await page.setViewportSize({ width: 1000, height: 660 })
      await start((data) => {
        accounts(6)(data)
        data.view.layout = 'list'
      })
      await page.getByText('Client').waitFor()
      await save(page, 'list', theme)
    })

    test('update', async ({ page, start }) => {
      await start(accounts(1), () => (window.fake.update = { result: 'newer', version: '0.2.0', installs: true }))
      await page.getByRole('button', { name: 'Settings' }).click()
      await page.locator('#update-button').click()
      await page.getByText('0.2.0').waitFor()
      await save(page, 'update', theme, { part: '.about', radius: 16 })
    })
  })
}
