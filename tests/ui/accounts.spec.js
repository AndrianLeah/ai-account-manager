import { account, edit, expect, openMenu, test } from './fake.js'

const status = (name, value) => (data) => (data.accounts.find((a) => a.name === name).status = value)

test('shows each account with its app, its status and its look', async ({ page, start }) => {
  await start(status('Codex', 'running'))
  await expect(page.locator('.account')).toHaveCount(5)
  const work = account(page, 'Work')
  await expect(work).toContainText('Claude')
  await expect(work).toContainText('Closed')
  await expect(work.locator('img')).toHaveAttribute('src', 'avatars/fox.svg')
  await expect(account(page, 'Side projects').locator('.art')).toHaveText('SP')
  await expect(account(page, 'Side projects')).toHaveCSS('--own', '#12ab9f')
  await expect(account(page, 'Codex')).toContainText('Running')
})

test('a name is only text, whatever is in it', async ({ page, start }) => {
  const name = '<img src=x onerror=alert(1)>'
  await start((data) => (data.accounts[0].name = name))
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await expect(page.locator('img[src=x]')).toHaveCount(0)
})

test('opens an account and shows how it goes', async ({ page, start, calls, fake }) => {
  await start()
  await account(page, 'Work').locator('.account-open').click()
  await expect(account(page, 'Work')).toContainText('Opening…')
  await account(page, 'Work').locator('.account-open').click()
  expect(await calls()).toEqual([['open', { id: 'id-1' }]])
  await fake(() => (window.fake.data.accounts[0].status = 'running'))
  await expect(account(page, 'Work')).toContainText('Running')
})

test('says so when the app never shows up', async ({ page, start }) => {
  await page.clock.install()
  await start()
  await account(page, 'Work').locator('.account-open').click()
  await expect(account(page, 'Work')).toContainText('Opening…')
  await page.clock.runFor(30_000)
  await expect(page.getByRole('dialog')).toContainText("Claude didn't open")
  await expect(account(page, 'Work')).toContainText('Closed')
})

test('says why an account did not open, without closing what the user is doing', async ({ page, start, fake }) => {
  await start()
  await fake(() => {
    window.fake.fails.open = 'No app.'
    window.fake.holds.open = () => new Promise((resolve) => (window.fake.release = resolve))
  })
  await account(page, 'Work').locator('.account-open').click()
  await edit(page, 'Codex')
  await fake(() => window.fake.release())
  await expect(page.locator('#toast')).toHaveText("Work didn't open. No app.")
  await expect(page.getByRole('dialog')).toContainText('Edit account')
  await page.keyboard.press('Escape')
  await account(page, 'Work').locator('.account-open').click()
  await fake(() => window.fake.release())
  await expect(page.getByRole('dialog')).toContainText("Work didn't open")
})

test('a missing folder is asked about first', async ({ page, start, calls }) => {
  await start(status('Work', 'missing'))
  await expect(account(page, 'Work')).toContainText('Folder missing')
  await account(page, 'Work').locator('.account-open').click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  expect(await calls()).toEqual([])
  await account(page, 'Work').locator('.account-open').click()
  await page.getByRole('button', { name: 'Sign in again' }).click()
  await expect.poll(calls).toEqual([['open', { id: 'id-1' }]])
})

test('removing is confirmed, and Enter does not do it by itself', async ({ page, start, calls }) => {
  await start()
  await openMenu(page, 'Work')
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await expect(page.getByRole('dialog')).toContainText('Recycle Bin')
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await calls()).toEqual([])
  await openMenu(page, 'Work')
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(account(page, 'Work')).toHaveCount(0)
  expect(await calls()).toEqual([['remove', { id: 'id-1' }]])
})

test('a running account has to be quit first; a normal sign-in is only taken off', async ({ page, start }) => {
  await start(status('Work', 'running'))
  await openMenu(page, 'Work')
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await expect(page.getByRole('dialog')).toContainText('Work is running')
  await page.getByRole('button', { name: 'OK' }).click()
  await openMenu(page, 'Claude')
  await page.getByRole('menuitem', { name: 'Take off the list' }).click()
  await expect(page.getByRole('dialog')).toContainText('nothing is deleted')
})

test('the filters show one app at a time, and go when there is only one', async ({ page, start, fake }) => {
  await start()
  const filters = page.locator('#filters .row')
  await expect(filters).toHaveText([/All\s*5/, /Claude\s*2/, /Codex\s*2/, /VS Code\s*1/])
  await filters.nth(2).click()
  await expect(page.locator('.account')).toHaveCount(2)
  await expect(filters.nth(2)).toHaveAttribute('aria-current', 'true')
  await fake(() => (window.fake.data.accounts = window.fake.data.accounts.filter((a) => a.app === 'claude')))
  await expect(filters).toHaveCount(1)
  await expect(page.locator('.account')).toHaveCount(2)
})

for (const layout of ['grid', 'list']) {
  test(`without accounts there is a card that adds the first one (${layout})`, async ({ page, start }) => {
    await start((data) => {
      data.accounts = []
      data.view.layout = layout
    })
    const card = page.getByRole('button', { name: 'New account There are no accounts here yet.' })
    await expect(card).toHaveCSS('background-color', 'rgb(249, 87, 97)')
    const crab = card.locator('img')
    expect(await crab.evaluate((image) => image.decode().then(() => image.naturalWidth > 0))).toBe(true)
    await page.keyboard.press('ArrowRight')
    await expect(card).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toContainText('New account')
  })
}
