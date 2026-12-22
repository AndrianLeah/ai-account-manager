// What can be done with an account.
import { accountForm } from './account-form.js'
import { backend } from './backend.js'
import { $, icon, make, makeButton } from './dom.js'
import { ask, tell } from './messages.js'
import { closePopover, openPopover } from './popover.js'
import { accountById, appById, onChange, refresh, store, update } from './store.js'

/** How long an app may take to show up before the user is told. */
const PATIENCE = 25_000
const BIN = { windows: 'Recycle Bin', macos: 'Bin', linux: 'trash' }

export async function openAccount(id) {
  const account = accountById(id)
  if (!account || store.opening.has(id)) return
  const app = appById(account.app).name
  if (account.status === 'missing') {
    const again = await ask({
      title: `The folder of ${account.name} is missing`,
      text: `It was deleted or can't be reached, and the sign-in was in it. If it is on another drive, connect that first. Otherwise ${app} can start again from the sign-in page.`,
      action: 'Sign in again',
    })
    if (!again) return
  }
  try {
    await backend.open(id)
    if (account.status !== 'running') store.opening.set(id, Date.now() + PATIENCE)
    update()
  } catch (error) {
    tell(`${account.name} didn't open`, String(error))
  }
  refresh()
}

// An account that is running isn't being opened any more; one that takes too long didn't open.
onChange(({ opening }) => {
  for (const id of opening.keys()) if ((accountById(id)?.status ?? 'running') === 'running') opening.delete(id)
})
export function giveUpOnLateOnes(now = Date.now()) {
  for (const [id, until] of store.opening) {
    if (now <= until) continue
    store.opening.delete(id)
    const app = appById(accountById(id).app).name
    tell(`${app} didn't open`, `Try again. If it still doesn't open, start ${app} the normal way to see what it says.`)
  }
  update()
}

export async function addAccount() {
  const { apps, free_look: look } = store.data
  const installed = apps.filter((a) => a.installed)
  if (!installed.length) {
    return tell('Nothing to open yet', 'Install Claude, Codex or VS Code on this computer, then add an account.')
  }
  const form = accountForm(store.data, { look, apps: installed, app: store.filter })
  let id
  const added = await ask({
    title: 'New account',
    text: 'It opens in its own window, where you sign in once.',
    action: 'Add and open',
    ...form,
    submit: async () => {
      id = await backend.add(form.values())
    },
  })
  if (!added) return
  store.page = 'accounts'
  await refresh()
  openAccount(id)
}

async function editAccount({ id, name, avatar, colour }) {
  const form = accountForm(store.data, { name, look: { avatar, colour } })
  await ask({ title: 'Edit account', action: 'Save', ...form, submit: () => backend.edit({ id, ...form.values() }) })
  refresh()
}

async function removeAccount({ id, name, app: appId, normal, status }) {
  const app = appById(appId).name
  const bin = BIN[store.data.system] ?? BIN.linux
  if (status === 'running' && !normal) {
    const text = `Quit that ${app}, then remove the account. It may still be open near the clock or in the menu bar.`
    return tell(`${name} is running`, text)
  }
  const text = normal
    ? `This is the sign-in ${app} uses normally. It only leaves this list: nothing is deleted.`
    : `Its sign-in, settings and local files go to the ${bin}. To make the sign-in useless too, sign out in ${app} first, or empty the ${bin} afterwards.`
  await ask({ title: `Remove ${name}?`, text, action: 'Remove', danger: true, submit: () => backend.remove(id) })
  refresh()
}

export function accountMenu(id, x, y) {
  const account = accountById(id)
  if (!account) return
  const item = (picture, words, act) => {
    const click = () => {
      closePopover({ backToOpener: true }) // where the keyboard is again once a dialog closes
      act(account)
    }
    return makeButton({ class: 'row', role: 'menuitem', on: { click } }, icon(picture), make('span', {}, words))
  }
  const menu = $('#account-menu')
  menu.replaceChildren(
    item('edit', 'Edit', editAccount),
    item('bin', account.normal ? 'Take off the list' : 'Remove', removeAccount),
  )
  openPopover(menu, `[data-more="${CSS.escape(id)}"]`, x, y)
  menu.firstChild.focus()
}
