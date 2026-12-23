// What can be done with an account.
import { editForm, newForm } from './account-form.ts'
import { backend } from './backend.ts'
import { $, icon, make, makeButton } from './dom.ts'
import { ask, tell } from './messages.ts'
import { closePopover, openPopover } from './popover.ts'
import type { Account } from './rust.ts'
import { accountById, appName, refresh, store, update } from './store.ts'

/** How long an app may take to show up before the user is told. */
const PATIENCE = 25_000

export async function openAccount(id: string) {
  const account = accountById(id)
  if (!account || store.opening.has(id)) return
  const app = appName(account.app)
  if (account.status === 'missing') {
    const again = await ask({
      title: `The folder of ${account.name} is missing`,
      text: `It was deleted or can't be reached, and the sign-in was in it. If it is on another drive, connect that first. Otherwise ${app} can start again from the sign-in page.`,
      action: 'Sign in again',
    })
    if (!again) return
  }
  // Before Rust answers, so that a second click doesn't start the app twice.
  if (account.status !== 'running') store.opening.set(id, Date.now() + PATIENCE)
  update()
  try {
    await backend.open(id)
  } catch (error) {
    store.opening.delete(id)
    tell(`${account.name} didn't open`, String(error))
  }
  await refresh()
}

/** An app that is late may have opened all the same: only the app itself can say what went wrong. */
export function giveUpOnLateOnes(now = Date.now()) {
  for (const [id, until] of store.opening) {
    if (now <= until) continue
    store.opening.delete(id)
    const account = accountById(id)
    if (!account) continue
    const app = appName(account.app)
    const text = `If its window is there already, all is well. Otherwise try again, or start ${app} the normal way to see what it says.`
    tell(`${app} is taking long to open`, text)
  }
  update()
}

export async function addAccount() {
  if (!store.data) return
  const installed = store.data.apps.filter((a) => a.installed)
  const start = installed.find((a) => a.id === store.filter) ?? installed[0]
  if (!start) {
    const names = new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(store.data.apps.map((a) => a.name))
    tell('Nothing to open yet', `Install ${names} on this computer, then add an account.`)
    return
  }
  const { values, ...form } = newForm(store.data, installed, start)
  let id = ''
  const added = await ask({
    title: 'New account',
    text: 'It opens in its own window, where you sign in once.',
    action: 'Add and open',
    ...form,
    submit: async () => {
      id = await backend.add(values())
    },
  })
  if (!added) return
  const { app } = values()
  update({ page: 'accounts', filter: store.filter === app ? app : 'all' })
  await refresh()
  await openAccount(id)
}

async function editAccount(account: Account) {
  if (!store.data) return
  const { values, ...form } = editForm(store.data, account)
  const submit = () => backend.edit({ id: account.id, ...values() })
  await ask({ title: 'Edit account', action: 'Save', ...form, submit })
  await refresh()
}

async function removeAccount({ id, name, app: appId, normal, status }: Account) {
  if (!store.data) return
  const { bin } = store.data
  const app = appName(appId)
  if (status === 'running' && !normal) {
    const text = `Quit that ${app}, then remove the account. It may still be open near the clock or in the menu bar.`
    tell(`${name} is running`, text)
    return
  }
  const text = normal
    ? `This is the sign-in ${app} uses normally. It only leaves this list: nothing is deleted.`
    : `Its sign-in, settings and local files go to the ${bin}. To make the sign-in useless too, sign out in ${app} first, or empty the ${bin} afterwards.`
  await ask({ title: `Remove ${name}?`, text, action: 'Remove', danger: true, submit: () => backend.remove(id) })
  await refresh()
}

export function accountMenu(id: string, x: number, y: number) {
  const account = accountById(id)
  if (!account) return
  const item = (picture: string, words: string, act: (account: Account) => unknown) => {
    const click = () => {
      closePopover({ backToOpener: true }) // where the keyboard is again once a dialog closes
      const now = accountById(id) // it may have changed since the menu was opened
      if (now) act(now)
    }
    return makeButton({ class: 'row', role: 'menuitem', on: { click } }, icon(picture), make('span', {}, words))
  }
  const edit = item('edit', 'Edit', editAccount)
  const remove = item('bin', account.normal ? 'Take off the list' : 'Remove', removeAccount)
  $('#account-menu').replaceChildren(edit, remove)
  openPopover('#account-menu', `[data-more="${CSS.escape(id)}"]`, x, y)
  edit.focus()
}
