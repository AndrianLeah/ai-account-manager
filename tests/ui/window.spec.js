import { account, edit, expect, openMenu, test } from './fake.js'

const settings = (page) => page.getByRole('button', { name: 'Settings' }).click()
const focused = (page) => page.locator(':focus')

test('the view can be changed in both places, which agree', async ({ page, start, calls }) => {
  await start()
  await expect(page.locator('.accounts')).toHaveClass(/grid medium/)
  await page.getByRole('button', { name: 'Grid options' }).click()
  const options = page.locator('#options')
  await options.getByRole('button', { name: 'Large' }).click()
  await options.getByRole('checkbox', { name: 'Centre the accounts' }).uncheck()
  await expect(page.locator('.accounts')).toHaveClass(/grid large/)
  await expect(page.locator('.centred')).toHaveCount(0)
  await settings(page)
  const page2 = page.locator('#settings-page')
  await expect(page2.getByRole('button', { name: 'Large' })).toHaveAttribute('aria-pressed', 'true')
  await page2.getByRole('button', { name: 'List' }).click()
  await expect(page2.getByRole('button', { name: 'Large' })).toBeDisabled()
  await expect(page2.getByRole('checkbox', { name: /Centre the accounts/ })).toBeDisabled()
  await page.locator('#filters .row').first().click()
  await expect(page.locator('.accounts')).toHaveClass(/list/)
  await expect(page.getByRole('button', { name: 'Grid options' })).toBeHidden()
  const last = (await calls()).at(-1)
  expect(last).toEqual([
    'set_view',
    { view: { layout: 'list', centred: false, size: 'large', sidebar: true, check_at_start: false } },
  ])
})

test('a view that cannot be saved goes back', async ({ page, start, fake }) => {
  await start()
  await fake(() => (window.fake.fails.set_view = 'The disk is full.'))
  await page.getByRole('button', { name: 'List' }).first().click()
  await expect(page.locator('#toast')).toHaveText('The disk is full.')
  await expect(page.locator('.accounts')).toHaveClass(/grid/)
})

test('an answer that comes late does not undo a newer one', async ({ page, start, fake }) => {
  await start()
  await fake(() => (window.fake.holds.state = () => new Promise((resolve) => (window.fake.release = resolve))))
  await page.waitForFunction(() => window.fake.release) // an answer from before the change is on its way
  await fake(() => delete window.fake.holds.state)
  await page.getByRole('button', { name: 'List' }).first().click()
  await expect(page.locator('.accounts')).toHaveClass(/list/)
  await page.evaluate(() => {
    window.fake.seen = []
    const watch = () => window.fake.seen.push(document.querySelector('#accounts').className)
    new MutationObserver(watch).observe(document.querySelector('#accounts'), { attributes: true })
    window.fake.release()
  })
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => window.fake.seen)).toEqual([])
})

test('a first answer that fails is asked for again', async ({ page, start, fake }) => {
  await start(undefined, () => (window.fake.fails.state = 'Not now.'))
  await expect(page.locator('#toast')).toHaveText('Not now.')
  await fake(() => delete window.fake.fails.state)
  await expect(page.locator('.account')).toHaveCount(5)
})

test('what was repaired is said once, until it is dismissed', async ({ page, start }) => {
  await start((data) => (data.notice = 'The list was restored.'))
  const notice = page.locator('#notice')
  await expect(notice).toContainText('The list was restored.')
  await page.waitForTimeout(1700)
  await expect(notice).toBeVisible()
  await notice.getByRole('button', { name: 'Dismiss' }).click()
  await expect(notice).toBeHidden()
})

test('the update check says each answer in words', async ({ page, start, fake, calls }) => {
  await start()
  await settings(page)
  const [text, button] = [page.locator('#update-text'), page.locator('#update-button')]
  await expect(page.locator('#version')).toHaveText('Version 1.2.3.')
  expect(await calls()).toEqual([])
  await button.click()
  await expect(text).toHaveText('You have the latest version.')
  await fake(() => (window.fake.fails.check_update = "GitHub can't be reached."))
  await button.click()
  await expect(text).toHaveText("GitHub can't be reached.")
  await fake(() => {
    delete window.fake.fails.check_update
    window.fake.update = { result: 'newer', version: '2.0.0', installs: false }
  })
  await button.click()
  await expect(text).toHaveText('A newer one, 2.0.0, is available.')
  await expect(page.getByRole('button', { name: 'Update available' })).toBeVisible()
  await expect(button).toHaveText('Open download page')
  await button.click()
  expect((await calls()).at(-1)[0]).toBe('show_update')
})

test('an update is downloaded only with a click, and one that fails can be tried again', async ({
  page,
  start,
  fake,
  calls,
}) => {
  await start(
    (data) => (data.view.check_at_start = true),
    () => (window.fake.update = { result: 'newer', version: '2.0.0', installs: true }),
  )
  await page.getByRole('button', { name: 'Update available' }).click()
  const [text, button] = [page.locator('#update-text'), page.locator('#update-button')]
  await expect(button).toHaveText('Update')
  expect(await calls()).toEqual([['check_update', undefined]])
  await fake(() => {
    window.fake.holds.install_update = () => new Promise((resolve) => (window.fake.release = resolve))
    window.fake.fails.install_update = "GitHub can't be reached."
  })
  await button.click()
  await expect(text).toHaveText('Downloading 2.0.0. Its installer then replaces this window.')
  await expect(button).toBeDisabled()
  await fake(() => window.fake.release())
  await expect(text).toHaveText("GitHub can't be reached.")
  await expect(button).toHaveText('Update')
  await button.click()
  expect((await calls()).filter(([name]) => name === 'install_update')).toHaveLength(2)
})

test('at startup it checks quietly, and only if the user wants', async ({ page, start, calls }) => {
  await start(
    (data) => (data.view.check_at_start = true),
    () => (window.fake.fails.check_update = 'Offline.'),
  )
  await expect.poll(calls).toEqual([['check_update', undefined]])
  await settings(page)
  await expect(page.locator('#update-text')).toHaveText('Nothing is downloaded unless you choose to update.')
  await page.getByRole('checkbox', { name: /Check at startup/ }).uncheck()
  expect((await calls()).at(-1)[1].view.check_at_start).toBe(false)
})

test('the arrows move between accounts, like a remote', async ({ page, start }) => {
  await start()
  await account(page, 'Work').locator('.account-open').focus()
  await page.keyboard.press('ArrowRight')
  await expect(focused(page)).toHaveAttribute('data-open', 'id-2')
  await page.waitForTimeout(1700) // it stays there when the accounts are drawn again
  await page.evaluate(() => (window.fake.data.accounts[3].status = 'running'))
  await expect(account(page, 'Codex')).toContainText('Running')
  await expect(focused(page)).toHaveAttribute('data-open', 'id-2')
})

test('a menu gives the keyboard back to what opened it', async ({ page, start }) => {
  await start()
  await openMenu(page, 'Work')
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Remove' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('#account-menu')).toBeHidden()
  await expect(page.getByRole('button', { name: 'More for Work' })).toBeFocused()
  await edit(page, 'Work')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'More for Work' })).toBeFocused()
})

test('a click elsewhere, or again on its button, closes a menu', async ({ page, start }) => {
  await start()
  const more = page.getByRole('button', { name: 'More for Work' })
  await openMenu(page, 'Work')
  await more.click()
  await expect(page.locator('#account-menu')).toBeHidden()
  await account(page, 'Codex').click({ button: 'right' })
  await expect(page.locator('#account-menu')).toBeVisible()
  await page.locator('#accounts-title').click()
  await expect(page.locator('#account-menu')).toBeHidden()
})

test('in the sidebar every app has its own icon', async ({ page, start }) => {
  await start()
  const icons = page.locator('#filters use')
  expect(await icons.evaluateAll((all) => all.map((use) => use.getAttribute('href')))).toEqual([
    '#people',
    '#claude',
    '#codex',
    '#vscode',
  ])
})

test('the sidebar hides, and the window has its buttons except on a Mac', async ({ page, start, calls }) => {
  await start()
  const name = page.locator('.brand:visible')
  await expect(name).toHaveText('AI Account Manager')
  await page.getByRole('button', { name: 'Hide sidebar' }).click()
  await expect(page.locator('.sidebar')).toBeHidden()
  await expect(name).toHaveText('AI Account Manager')
  await page.getByRole('button', { name: 'Show sidebar' }).click()
  await expect(page.locator('.sidebar')).toBeVisible()
  await page.getByRole('button', { name: 'Minimise' }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  expect((await calls()).slice(-2)).toEqual([['minimize'], ['close']])
  await page.evaluate(() => (window.fake.data.system = 'macos'))
  await expect(page.locator('.window-buttons')).toBeHidden()
  await expect(name).toHaveCount(0)
})

test('on a card the name is above the picture, at every size', async ({ page, start }) => {
  await start((data) => {
    const statuses = ['running', 'new', 'missing', 'closed', 'unavailable']
    data.accounts.forEach((a, i) => (a.status = statuses[i]))
  })
  for (const size of ['small', 'medium', 'large']) {
    await page.evaluate((size) => (window.fake.data.view.size = size), size)
    await expect(page.locator('.accounts')).toHaveClass(new RegExp(size))
    for (const card of await page.locator('.account-card').all()) {
      const box = (part) => card.locator(part).boundingBox()
      const [whole, name, about, art] = [
        await card.boundingBox(),
        ...(await Promise.all(['.account-name', '.account-about', '.art'].map(box))),
      ]
      expect(name.y - whole.y).toBeLessThan(24)
      expect(about.y).toBeGreaterThanOrEqual(name.y + name.height - 1)
      expect(Math.abs(art.y + art.height - whole.y - whole.height)).toBeLessThan(1)
    }
  }
})

test('a card always shows the whole status, whatever the app and the font', async ({ page, start }) => {
  await start((data) => {
    const statuses = ['running', 'opening', 'closed', 'new', 'missing', 'unavailable']
    const [account] = data.accounts
    data.accounts = data.apps.flatMap((app) =>
      statuses.map((status) => ({ ...account, id: `${app.id}-${status}`, app: app.id, status })),
    )
  })
  // Many Linux computers have a wider font than Windows: this one is as wide.
  for (const font of ['', 'Verdana, "DejaVu Sans"']) {
    for (const size of ['small', 'medium', 'large']) {
      await page.evaluate(
        ([font, size]) => {
          document.body.style.fontFamily = font
          window.fake.data.view.size = size
        },
        [font, size],
      )
      await expect(page.locator('.accounts')).toHaveClass(new RegExp(size))
      const cut = await page.locator('.account-about').evaluateAll((all) =>
        all
          .filter((about) => {
            const [line, status] = [about, about.querySelector('.account-status')].map((n) => n.getBoundingClientRect())
            const shown =
              status.top >= line.top - 1 && status.bottom <= line.bottom + 1 && status.right <= line.right + 1
            return !shown || about.lastChild.scrollWidth > about.lastChild.clientWidth
          })
          .map((about) => about.textContent),
      )
      expect(cut, `${size} ${font}`).toEqual([])
    }
  }
})

test('the buttons of an account show only on the one in use', async ({ page, start }) => {
  await start()
  const shown = () =>
    page.locator('.account-more').evaluateAll((all) => all.filter((n) => getComputedStyle(n).opacity === '1').length)
  await expect(page.locator('.account')).toHaveCount(5)
  expect(await shown()).toBe(0)
  await page.keyboard.press('ArrowRight')
  expect(await shown()).toBe(1)
})

for (const colorScheme of ['light', 'dark']) {
  test(`nothing is cut off in the smallest window (${colorScheme})`, async ({ page, start }) => {
    await page.emulateMedia({ colorScheme })
    await page.setViewportSize({ width: 560, height: 440 })
    await start((data) => (data.accounts[0].name = 'A name that is as long as it may be here'))
    const cut = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('button, input, h1, h2, p, b, .segments, dialog')]
          .filter((node) => node.checkVisibility() && !node.closest('.accounts, .avatars'))
          .filter((node) => {
            const { left, right } = node.getBoundingClientRect()
            return left < -0.5 || right > innerWidth + 0.5
          })
          .map((node) => node.outerHTML.slice(0, 80)),
      )
    for (const [layout, size] of [
      ['grid', 'small'],
      ['grid', 'medium'],
      ['grid', 'large'],
      ['list', 'large'],
    ]) {
      await page.evaluate(([layout, size]) => Object.assign(window.fake.data.view, { layout, size }), [layout, size])
      await expect(page.locator('.accounts')).toHaveClass(layout === 'grid' ? new RegExp(size) : /list/)
      expect(await cut()).toEqual([])
      expect(
        await page.evaluate(
          () =>
            document.querySelector('#accounts-page').scrollWidth - document.querySelector('#accounts-page').clientWidth,
        ),
      ).toBe(0)
    }
    await settings(page)
    expect(await cut()).toEqual([])
    // Whatever the card about the program says, all of it is there and none of it is on the crab.
    for (const words of ['Short.', 'GitHub is getting too many requests from here. Try again in an hour. '.repeat(3)]) {
      await page.locator('#update-text').evaluate((node, words) => (node.textContent = words), words)
      const [card, text, crab, button] = await Promise.all(
        ['', ' p', ' img', ' button'].map((part) => page.locator(`.about${part}`).boundingBox()),
      )
      expect(text.x + text.width).toBeLessThanOrEqual(crab.x)
      expect(button.y).toBeGreaterThanOrEqual(text.y + text.height)
      expect(button.y + button.height).toBeLessThan(card.y + card.height)
    }
    await page.getByRole('button', { name: 'New account' }).click()
    expect(await cut()).toEqual([])
  })
}

test('everything that can be clicked has a name', async ({ page, start }) => {
  await start()
  const nameless = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('button, input')]
        .filter((node) => node.checkVisibility())
        .filter((node) => !(node.innerText.trim() || node.ariaLabel || node.labels?.length))
        .map((node) => node.outerHTML),
    )
  expect(await nameless()).toEqual([])
  await settings(page)
  expect(await nameless()).toEqual([])
  await page.getByRole('button', { name: 'New account' }).click()
  await page.getByRole('checkbox', { name: 'Customise background colour' }).check()
  await page.getByRole('button', { name: 'Custom colour' }).click()
  expect(await nameless()).toEqual([])
})
