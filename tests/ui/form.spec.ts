import type { Page } from '@playwright/test'
import { account, boxOf, edit, expect, test } from './fake.ts'

const dialog = (page: Page) => page.getByRole('dialog')
const newAccount = (page: Page) => page.getByRole('button', { name: 'New account' }).click()
const choice = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true })
const radio = (page: Page, name: string) => dialog(page).getByRole('radio', { name, exact: true })
const customise = (page: Page) => dialog(page).getByRole('checkbox', { name: 'Customise background colour' })
const preview = (page: Page) => page.locator('.preview .art')

test('adds an account with the look on offer and opens it', async ({ page, start, calls }) => {
  await start()
  await newAccount(page)
  await expect(page.getByLabel('Name')).toBeFocused()
  await page.keyboard.type('Studio')
  await choice(page, 'Codex').click()
  await choice(page, 'Add and open').click()
  await expect(account(page, 'Studio')).toContainText('Opening…')
  const look = await page.evaluate(() => window.fake.data.free_look)
  expect(await calls()).toEqual([
    ['add', { name: 'Studio', app: 'codex', normal: false, look }],
    ['open', { id: 'id-6' }],
  ])
})

test('offers the sign-in an app already has, when it has one that is not on the list', async ({
  page,
  start,
  calls,
}) => {
  await start((data) => {
    data.accounts = data.accounts.filter((a) => a.name !== 'Codex')
    for (const app of data.apps) if (app.id === 'codex') app.normal_free = true
  })
  await newAccount(page)
  const normal = dialog(page).getByRole('checkbox', { name: 'Use the sign-in Codex already has' })
  await expect(normal).toBeHidden()
  await choice(page, 'Codex').click()
  await normal.check()
  await page.getByLabel('Name').fill('Mine')
  await page.keyboard.press('Enter')
  await expect(account(page, 'Mine')).toBeVisible()
  expect((await calls())[0]).toMatchObject(['add', { app: 'codex', normal: true }])
})

test('with one app installed there is nothing to choose', async ({ page, start }) => {
  await start((data) => data.apps.forEach((app) => (app.installed = app.id === 'claude')))
  await newAccount(page)
  await expect(page.locator('[data-part=app]')).toBeHidden()
})

test('says what a VS Code account shares, unless it is the normal sign-in', async ({ page, start }) => {
  await start((data) => {
    data.accounts = data.accounts.filter((a) => a.app !== 'vscode')
    for (const app of data.apps) if (app.id === 'vscode') app.normal_free = true
  })
  await newAccount(page)
  const about = page.locator('[data-part=about-app]')
  await expect(about).toBeEmpty()
  await choice(page, 'VS Code').click()
  await expect(about).toContainText('only for this account')
  await dialog(page).getByRole('checkbox', { name: 'Use the sign-in VS Code already has' }).check()
  await expect(about).toBeEmpty()
})

test('with no app installed it says what to do', async ({ page, start }) => {
  await start((data) => data.apps.forEach((app) => (app.installed = false)))
  await newAccount(page)
  await expect(dialog(page)).toContainText('Nothing to open yet')
})

test('what is wrong is said in the form, which stays as it was', async ({ page, start, fake }) => {
  await start()
  await newAccount(page)
  await page.getByLabel('Name').fill('Work')
  await fake(() => (window.fake.fails.add = 'There is already an account with this name.'))
  await choice(page, 'Add and open').click()
  await expect(page.getByRole('alert')).toHaveText('There is already an account with this name.')
  await expect(page.getByLabel('Name')).toBeFocused()
  await fake(() => delete window.fake.fails.add)
  await page.getByLabel('Name').fill('Other')
  await page.keyboard.press('Enter')
  await expect(account(page, 'Other')).toBeVisible()
})

test('a picture comes in its own colour, and can have another', async ({ page, start, calls }) => {
  await start()
  await edit(page, 'Work')
  await expect(page.getByLabel('Name')).toHaveValue('Work')
  await expect(radio(page, 'Fox')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.colour-choice')).toBeHidden()
  await radio(page, 'Cat').click()
  await expect(preview(page)).toHaveCSS('--own', '#7fadd9')
  await customise(page).check()
  await radio(page, 'Forest').click()
  await expect(preview(page)).toHaveCSS('--own', '#3f7a54')
  await expect(radio(page, 'Fox').locator('.art')).toHaveCSS('--own', '#3f7a54')
  await choice(page, 'Save').click()
  await expect(dialog(page)).toBeHidden()
  expect(await calls()).toEqual([['edit', { id: 'id-1', name: 'Work', look: { avatar: 'cat', colour: '#3f7a54' } }]])
  await edit(page, 'Work')
  await customise(page).uncheck()
  await choice(page, 'Save').click()
  const last = async () => (await calls()).at(-1)
  await expect.poll(last).toMatchObject(['edit', { look: { avatar: 'cat', colour: null } }])
})

test('initials follow the name and always have a colour', async ({ page, start }) => {
  await start()
  await edit(page, 'Work')
  await choice(page, 'Initials').click()
  await expect(preview(page)).toHaveText('W')
  await page.getByLabel('Name').fill('big idea')
  await expect(preview(page)).toHaveText('BI')
  await expect(page.locator('.avatars')).toBeHidden()
  await expect(customise(page)).toBeHidden()
  await expect(page.locator('.colour-choice')).toBeVisible()
  await choice(page, 'Characters').click()
  await expect(radio(page, 'Fox')).toHaveAttribute('aria-checked', 'true')
})

test('any colour can be picked, and is kept among the recent ones', async ({ page, start, calls }) => {
  await start()
  await edit(page, 'Work')
  await choice(page, 'Initials').click()
  const button = dialog(page).getByRole('button', { name: 'Custom colour' })
  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(button).toHaveCSS('outline-style', 'solid')
  const code = page.getByLabel('Colour code')
  await code.fill('ABCDEF')
  await expect(preview(page)).toHaveCSS('--own', '#abcdef')
  await code.press('Enter')
  await expect(page.locator('.colour-picker')).toBeHidden()
  await expect(button).toBeFocused()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(radio(page, '#abcdef')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('[data-colours=recent] button')).toHaveCount(2)
  await choice(page, 'Save').click()
  await expect.poll(calls).toHaveLength(1)
  expect(await calls()).toMatchObject([['edit', { look: { avatar: 'initials', colour: '#abcdef' } }]])
})

test('the colour panel works with the mouse and with the keyboard', async ({ page, start }) => {
  await start()
  await edit(page, 'Side projects')
  await dialog(page).getByRole('button', { name: 'Custom colour' }).click()
  const shade = page.getByRole('slider', { name: 'Shade' })
  await expect(shade).toBeFocused()
  const { x, y, width, height } = await boxOf(shade)
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width + 40, y - 40)
  await page.mouse.up()
  await page.getByLabel('Hue').fill('0')
  await expect(page.getByLabel('Colour code')).toHaveValue('#ff0000')
  await shade.press('Shift+ArrowDown')
  await expect(page.getByLabel('Colour code')).toHaveValue('#e60000')
  await page.keyboard.press('Escape')
  await expect(page.locator('.colour-picker')).toBeHidden()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
})

test('the arrows choose among the avatars', async ({ page, start }) => {
  await start()
  await edit(page, 'Claude')
  const chosen = page.locator('.avatars [aria-checked=true]')
  await chosen.focus()
  await page.keyboard.press('ArrowRight')
  await expect(chosen).toBeFocused()
  await expect(chosen).toHaveAttribute('data-choice', 'cat')
  await page.keyboard.press('ArrowDown')
  await expect(chosen).not.toHaveAttribute('data-choice', 'cat')
  await expect(chosen).toBeFocused()
  await expect(page.locator('.avatars [tabindex="0"]')).toHaveCount(1)
  const inFirstRow = await page
    .locator('.avatars button')
    .evaluateAll((all: HTMLElement[]) => all.filter((b) => b.offsetTop === all[0]?.offsetTop).length)
  expect(inFirstRow).toBe(8)
})
